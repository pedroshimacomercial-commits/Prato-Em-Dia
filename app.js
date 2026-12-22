(function () {
  "use strict";

  const nutrition = window.PratoNutrition;
  const storage = window.PratoStorage;
  const content = document.querySelector("#app-content");
  const dateElement = document.querySelector("#today-date");
  const toast = document.querySelector("#app-toast");
  const mealOrder = ["breakfast", "lunch", "snack", "dinner"];
  const mealNames = {
    breakfast: "Café da manhã",
    lunch: "Almoço",
    snack: "Lanche",
    dinner: "Janta"
  };
  const mealWeights = {
    breakfast: 0.25,
    lunch: 0.35,
    snack: 0.15,
    dinner: 0.25
  };
  const loaded = storage.load();
  const state = loaded.state;
  let route = "dashboard";
  let registration = { category: null, description: "", draft: null, error: "", editing: null, needsReanalysis: false };
  let suggestedRange = null;
  let toastTimeout = null;
  let notificationShown = false;
  let renderedDateKey = todayKey();

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function remainingMealCategories(meals) {
    if (!meals.length) return mealOrder.slice();
    const completed = new Set(meals.map((meal) => meal.category));
    const latest = meals.slice().sort((left, right) => right.loggedAt - left.loggedAt)[0];
    const start = mealOrder.indexOf(latest.category);
    if (start < 0 || start >= mealOrder.length - 1) return [];
    return mealOrder.slice(start + 1).filter((category) => !completed.has(category));
  }

  function localDateKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function dateFromKey(key) {
    const [year, month, day] = String(key).split("-").map(Number);
    return new Date(year, month - 1, day, 12, 0, 0, 0);
  }

  function dateKeyOffset(offset) {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return localDateKey(date);
  }

  function todayKey() {
    return localDateKey(new Date());
  }

  function formatDate(date, options) {
    return new Intl.DateTimeFormat("pt-BR", options).format(date);
  }

  function formatKcal(value) {
    return Math.max(0, Math.round(Number(value) || 0)).toLocaleString("pt-BR");
  }

  function formatRange(min, max) {
    const low = Math.max(0, Math.round(Number(min) || 0));
    const high = Math.max(0, Math.round(Number(max) || 0));
    return low === high ? `${formatKcal(low)} kcal` : `${formatKcal(low)}–${formatKcal(high)} kcal`;
  }

  function showToast(message) {
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => { toast.hidden = true; }, 5000);
  }

  function persist(message) {
    const result = storage.save(state);
    if (!result.ok) {
      showToast(result.error);
      return false;
    }
    if (message) showToast(message);
    return true;
  }

  function applyTheme() {
    if (state.settings.theme === "system") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.dataset.theme = state.settings.theme;
    }
  }

  function updateTodayDate() {
    dateElement.dateTime = todayKey();
    dateElement.textContent = formatDate(new Date(), { weekday: "short", day: "numeric", month: "short" });
  }

  function activeRoute() {
    const requested = (window.location.hash.split("/")[1] || "dashboard").split("?")[0];
    return ["dashboard", "register", "progress", "profile", "settings"].includes(requested) ? requested : "dashboard";
  }

  function goTo(nextRoute) {
    if (activeRoute() === nextRoute) {
      route = nextRoute;
      render();
      return;
    }
    window.location.hash = `/${nextRoute}`;
  }

  function setNavigation() {
    document.querySelectorAll(".bottom-nav a").forEach((link) => {
      const selected = link.dataset.route === route;
      if (selected) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
  }

  function getDay(key) {
    const day = state.days[key];
    return day && Array.isArray(day.meals) ? day : { meals: [] };
  }

  function rangeOfMeal(meal) {
    if (Number.isFinite(meal.totalMin) && Number.isFinite(meal.totalMax)) {
      return { min: Math.max(0, meal.totalMin), max: Math.max(0, meal.totalMax) };
    }
    return (meal.items || []).reduce((total, item) => {
      const range = nutrition.rangeForItem(item);
      if (!range) return total;
      total.min += range.min;
      total.max += range.max;
      return total;
    }, { min: 0, max: 0 });
  }

  function rangeOfDay(key) {
    return getDay(key).meals.reduce((total, meal) => {
      const range = rangeOfMeal(meal);
      total.min += range.min;
      total.max += range.max;
      return total;
    }, { min: 0, max: 0 });
  }

  function goalRange() {
    if (!state.profile) return null;
    const min = Number(state.profile.goalMin);
    const max = Number(state.profile.goalMax);
    if (!Number.isFinite(min) || !Number.isFinite(max) || min < 1 || max < min) return null;
    return { min, max };
  }

  function remainingRange(consumed, target) {
    if (!target) return null;
    return {
      min: Math.max(0, target.min - consumed.max),
      max: Math.max(0, target.max - consumed.min)
    };
  }

  function getSuggestedCategory(meals) {
    if (!meals.length) return "breakfast";
    const latest = meals.slice().sort((left, right) => right.loggedAt - left.loggedAt)[0];
    const start = mealOrder.indexOf(latest.category);
    for (let step = 1; step <= mealOrder.length; step += 1) {
      const candidate = mealOrder[(start + step + mealOrder.length) % mealOrder.length];
      if (!meals.some((meal) => meal.category === candidate)) return candidate;
    }
    return mealOrder[(start + 1 + mealOrder.length) % mealOrder.length];
  }

  function nextCategory(category, meals) {
    const start = mealOrder.indexOf(category);
    const used = new Set(meals.map((meal) => meal.category));
    for (let step = 1; step <= mealOrder.length; step += 1) {
      const candidate = mealOrder[(Math.max(start, -1) + step) % mealOrder.length];
      if (!used.has(candidate)) return candidate;
    }
    return "breakfast";
  }

  function getNextAt(category, loggedAt, currentCategory) {
    const intervalHours = Number(state.settings.intervals[currentCategory]) || 3;
    const intervalAt = loggedAt + intervalHours * 60 * 60 * 1000;
    const schedule = state.settings.schedule[category];
    if (!schedule) return intervalAt;
    const [hours, minutes] = schedule.split(":").map(Number);
    const scheduled = new Date(loggedAt);
    scheduled.setHours(hours || 0, minutes || 0, 0, 0);
    return scheduled.getTime() > loggedAt ? Math.max(intervalAt, scheduled.getTime()) : intervalAt;
  }

  function startTimer(category, loggedAt, meals) {
    if (!state.settings.remindersEnabled) return;
    const upcoming = nextCategory(category, meals);
    state.timer = {
      active: true,
      paused: false,
      fired: false,
      sourceCategory: category,
      category: upcoming,
      nextAt: getNextAt(upcoming, loggedAt, category),
      remainingMs: null
    };
    notificationShown = false;
  }

  function formatCountdown(milliseconds) {
    const seconds = Math.max(0, Math.floor(milliseconds / 1000));
    const hours = String(Math.floor(seconds / 3600)).padStart(2, "0");
    const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
    const remainingSeconds = String(seconds % 60).padStart(2, "0");
    return `${hours}:${minutes}:${remainingSeconds}`;
  }

  function timerRemaining() {
    if (!state.timer || !state.timer.active) return 0;
    if (state.timer.paused) return Math.max(0, Number(state.timer.remainingMs) || 0);
    return Math.max(0, state.timer.nextAt - Date.now());
  }

  function fireReminder() {
    if (!state.timer || state.timer.fired || state.timer.paused || !state.settings.remindersEnabled) return;
    state.timer.fired = true;
    notificationShown = true;
    persist();
    showToast("O intervalo configurado terminou. Considere sua próxima refeição se fizer sentido para você.");
    if (state.settings.notificationsEnabled && "Notification" in window && Notification.permission === "granted") {
      const notification = new Notification("Lembrete de rotina", {
        body: "Está chegando a hora da sua próxima refeição. Siga sua fome e suas orientações pessoais."
      });
      notification.onclick = () => {
        window.focus();
        goTo("register");
        notification.close();
      };
    }
    if (route === "dashboard") renderDashboard();
  }

  function updateTimer() {
    if (todayKey() !== renderedDateKey) {
      renderedDateKey = todayKey();
      updateTodayDate();
      if (route === "dashboard" || route === "progress") render();
    }
    if (state.timer && state.timer.active && !state.timer.paused && timerRemaining() <= 0) fireReminder();
    const countdown = document.querySelector("#timer-countdown");
    if (countdown && state.timer && state.timer.active) {
      countdown.textContent = state.timer.paused ? "Pausado" : formatCountdown(timerRemaining());
    }
  }

  function displayWeight(kg) {
    return state.settings.unit === "imperial" ? `${(kg * 2.20462).toFixed(1)} lb` : `${Number(kg).toFixed(1)} kg`;
  }

  function displayWeightInput(kg) {
    if (kg == null || kg === "" || !Number.isFinite(Number(kg))) return "";
    return state.settings.unit === "imperial" ? (Number(kg) * 2.20462).toFixed(1) : Number(kg).toFixed(1);
  }

  function displayHeightInput(cm) {
    if (cm == null || cm === "" || !Number.isFinite(Number(cm))) return "";
    return state.settings.unit === "imperial" ? (Number(cm) / 2.54).toFixed(1) : String(Math.round(Number(cm)));
  }

  function displayGramsInput(grams) {
    if (grams == null || grams === "" || !Number.isFinite(Number(grams))) return "";
    return state.settings.unit === "imperial" ? (Number(grams) / 28.3495).toFixed(1) : String(Math.round(Number(grams)));
  }

  function gramsFromDisplay(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    return Math.round(state.settings.unit === "imperial" ? amount * 28.3495 : amount);
  }

  function renderItemsHtml(items, compact) {
    if (!items || !items.length) return "<p class=\"muted small\">Detalhes dos alimentos não disponíveis.</p>";
    return `<ul class="food-list ${compact ? "food-list-compact" : ""}">${items.map((item) => {
      const range = nutrition.rangeForItem(item);
      const amount = item.grams != null && Number.isFinite(Number(item.grams))
        ? `${displayGramsInput(item.grams)} ${state.settings.unit === "imperial" ? "oz" : "g"}`
        : "quantidade não informada";
      return `<li><span>${escapeHtml(item.name)}</span><span>${amount} · ${range ? formatRange(range.min, range.max) : "estimativa pendente"}</span></li>`;
    }).join("")}</ul>`;
  }

  function renderMealCard(meal, dateKey, compact) {
    const range = rangeOfMeal(meal);
    const time = new Date(meal.loggedAt);
    const editable = `<div class="meal-card-actions">
      <button type="button" class="button-link" data-action="edit-meal" data-date="${escapeHtml(dateKey)}" data-id="${escapeHtml(meal.id)}">Editar</button>
      <button type="button" class="button-link button-danger" data-action="delete-meal" data-date="${escapeHtml(dateKey)}" data-id="${escapeHtml(meal.id)}">Excluir</button>
    </div>`;
    return `<article class="meal-card ${compact ? "meal-card-compact" : ""}">
      <div class="meal-card-top">
        <div><span class="meal-time">${formatDate(time, { hour: "2-digit", minute: "2-digit" })}</span><h3>${escapeHtml(mealNames[meal.category] || mealNames.snack)}</h3></div>
        <strong class="meal-calories">~${formatRange(range.min, range.max)}</strong>
      </div>
      <p class="meal-description">${escapeHtml(meal.description)}</p>
      <details class="meal-details"><summary>Ver alimentos</summary>${renderItemsHtml(meal.items, true)}</details>
      ${editable}
    </article>`;
  }

  function renderTimerCard(meals) {
    if (!state.settings.remindersEnabled) {
      return `<section class="timer-card timer-muted"><div class="timer-icon" aria-hidden="true">◷</div><div><h2>Lembretes pausados</h2><p>Você pode ativá-los em Configurações. O timer é um apoio opcional de rotina.</p></div><a class="button-link" href="#/settings">Configurar</a></section>`;
    }
    if (!state.timer || !state.timer.active) {
      const suggested = getSuggestedCategory(meals);
      return `<section class="timer-card"><div class="timer-icon" aria-hidden="true">◷</div><div class="timer-copy"><span class="eyebrow">PRÓXIMA SUGESTÃO</span><h2>${escapeHtml(mealNames[suggested])}</h2><p>Após registrar uma refeição, seu lembrete opcional aparece aqui.</p></div><span class="timer-idle">--:--:--</span></section>`;
    }
    const timer = state.timer;
    const status = timer.paused ? "Contagem pausada" : timer.fired ? "Intervalo configurado concluído" : `Próxima sugestão: ${mealNames[timer.category] || mealNames.snack}`;
    const countdown = timer.paused ? "Pausado" : formatCountdown(timerRemaining());
    const mainAction = timer.paused
      ? `<button type="button" class="button-link" data-action="timer-resume">Retomar</button>`
      : `<button type="button" class="button-link" data-action="timer-pause">Pausar</button>`;
    return `<section class="timer-card ${timer.fired ? "timer-done" : ""}">
      <div class="timer-icon" aria-hidden="true">◷</div>
      <div class="timer-copy"><span class="eyebrow">LEMBRETE OPCIONAL</span><h2>${escapeHtml(status)}</h2><p>Ouça sua fome e siga as orientações profissionais que recebeu.</p></div>
      <strong id="timer-countdown" class="timer-countdown">${countdown}</strong>
      <div class="timer-actions">
        ${mainAction}
        <button type="button" class="button-link" data-action="timer-postpone">Adiar 15 min</button>
        <button type="button" class="button-link" data-action="timer-ignore">Ignorar</button>
        <button type="button" class="button-link" data-action="timer-register">Registrar refeição</button>
      </div>
    </section>`;
  }

  function renderDistribution(consumed, target, meals) {
    if (!target) return "";
    const remaining = remainingRange(consumed, target);
    if (!remaining) return "";
    if (consumed.min >= target.max) {
      return `<section class="soft-card distribution-card"><span class="eyebrow">SALDO DO DIA</span><h2>Você chegou à faixa estimada</h2><p>Seu consumo já está na faixa ou acima dela. Não é necessário compensar; use o acompanhamento como informação, não como obrigação.</p></section>`;
    }
    const pending = remainingMealCategories(meals);
    const weightTotal = pending.reduce((sum, category) => sum + mealWeights[category], 0);
    const previews = pending.slice(0, 3).map((category) => {
      const share = weightTotal ? mealWeights[category] / weightTotal : 0;
      return `<li><span>${escapeHtml(mealNames[category])}</span><strong>~${formatRange(remaining.min * share, remaining.max * share)}</strong></li>`;
    }).join("");
    return `<section class="soft-card distribution-card">
      <span class="eyebrow">IDEIA FLEXÍVEL PARA O RESTO DO DIA</span>
      <h2>Saldo estimado: ${formatRange(remaining.min, remaining.max)}</h2>
      <p>Se você fizer outras refeições, esta divisão ilustrativa acompanha a meta e o que já registrou. Não é preciso completar refeições nem compensar alimentos.</p>
      ${previews ? `<ul class="suggestion-list">${previews}</ul>` : ""}
    </section>`;
  }

  function renderDashboard() {
    const key = todayKey();
    const meals = getDay(key).meals.slice().sort((left, right) => left.loggedAt - right.loggedAt);
    const consumed = rangeOfDay(key);
    const target = goalRange();
    const profileName = state.profile && state.profile.name ? `, ${escapeHtml(state.profile.name)}` : "";
    const goalText = target ? formatRange(target.min, target.max) : "Defina uma meta no seu perfil";
    const remaining = remainingRange(consumed, target);
    const percent = target ? Math.round(((consumed.min + consumed.max) / 2) / ((target.min + target.max) / 2) * 100) : 0;
    const meterValue = Math.min(100, Math.max(0, percent));
    const progressState = !target ? "progress-ok" : percent >= 100 ? "progress-over" : percent >= 80 ? "progress-near" : "progress-ok";
    const statusText = !target ? "Defina sua meta para acompanhar o progresso" : percent >= 100 ? "Faixa estimada atingida ou ultrapassada" : percent >= 80 ? "Próximo do limite superior estimado" : "Dentro do acompanhamento diário";
    const latestMeals = meals.slice().reverse();
    const mealHistory = latestMeals.length
      ? latestMeals.map((meal) => renderMealCard(meal, key, true)).join("")
      : `<div class="empty-card"><span class="empty-icon" aria-hidden="true">＋</span><h2>Nenhuma refeição registrada hoje</h2><p>Comece quando quiser. O registro é uma estimativa, não uma cobrança.</p><a href="#/register" class="button button-secondary">Registrar refeição</a></div>`;

    content.innerHTML = `
      <section class="welcome-row">
        <div><p class="eyebrow">ACOMPANHAMENTO DE HOJE</p><h1>Olá${profileName}!</h1><p class="muted">${formatDate(new Date(), { weekday: "long", day: "numeric", month: "long" })}</p></div>
        <a href="#/profile" class="avatar-button" aria-label="Editar perfil">${state.profile && state.profile.name ? escapeHtml(state.profile.name.charAt(0).toLocaleUpperCase("pt-BR")) : "＋"}</a>
      </section>

      ${!state.profile ? `<section class="setup-callout"><div><span class="eyebrow">PRIMEIRO PASSO</span><h2>Configure seu acompanhamento</h2><p>Adicione seus dados básicos e escolha uma meta própria ou uma faixa estimada.</p></div><a href="#/profile" class="button button-primary">Configurar perfil</a></section>` : ""}

      <section class="daily-card">
        <div class="daily-card-heading"><div><span class="eyebrow">META DIÁRIA</span><h2>${goalText}</h2></div><span class="today-pill">Hoje</span></div>
        <div class="daily-stats">
          <div><span>Consumidas</span><strong>${formatRange(consumed.min, consumed.max)}</strong></div>
          <div><span>Restantes</span><strong>${remaining ? formatRange(remaining.min, remaining.max) : "Defina sua meta"}</strong></div>
        </div>
        <div class="progress-label"><span>Progresso estimado</span><strong>${Math.max(0, percent)}%</strong></div>
        <div class="progress-track ${progressState}" role="progressbar" aria-label="Percentual aproximado da meta consumido" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${meterValue}"><span style="width:${meterValue}%"></span></div>
        <p class="progress-caption">${escapeHtml(statusText)} · valores aproximados</p>
      </section>

      <a href="#/register" class="button button-primary button-register"><span aria-hidden="true">＋</span> Registrar refeição</a>
      ${renderTimerCard(meals)}
      ${renderDistribution(consumed, target, meals)}

      <section class="section-block">
        <div class="section-heading"><div><p class="eyebrow">RESUMO DO DIA</p><h2>Refeições de hoje</h2></div><span class="count-pill">${meals.length} ${meals.length === 1 ? "registro" : "registros"}</span></div>
        <div class="meal-stack">${mealHistory}</div>
      </section>
      <p class="disclaimer">Estimativas aproximadas baseadas em uma base local simplificada; não há IA ou serviço nutricional conectado. Os dados ficam somente neste navegador. Para necessidades clínicas, metas personalizadas ou alergias, consulte um profissional.</p>`;
  }

  function renderCategoryButtons(selected) {
    return `<div class="category-grid">${mealOrder.map((category) => `<button type="button" class="category-button ${category === selected ? "selected" : ""}" data-category="${category}" aria-pressed="${category === selected}"><span class="category-emoji" aria-hidden="true">${{
      breakfast: "☀",
      lunch: "◉",
      snack: "◌",
      dinner: "☾"
    }[category]}</span><span>${escapeHtml(mealNames[category])}</span></button>`).join("")}</div>`;
  }

  function ingredientRangeText(item) {
    const range = nutrition.rangeForItem(item);
    return range ? `~${formatRange(range.min, range.max)}` : "Informe quantidade para estimar";
  }

  function draftReady(item) {
    const range = nutrition.rangeForItem(item);
    return Boolean(range && Number(item.grams) > 0 && (!item.manual || String(item.name || "").trim()));
  }

  function draftTotals(items) {
    return items.reduce((total, item) => {
      const range = nutrition.rangeForItem(item);
      if (range) {
        total.min += range.min;
        total.max += range.max;
      }
      return total;
    }, { min: 0, max: 0 });
  }

  function renderDraftItems(items) {
    const options = nutrition.foods.map((food) => `<option value="${food.id}">${escapeHtml(food.name)}</option>`).join("");
    return items.map((item, index) => {
      const knownFoodOptions = `<option value="manual" ${item.manual || !item.foodId ? "selected" : ""}>Informar alimento manualmente</option>${options}`;
      const foodField = `<label class="field-label">Alimento<select data-item-index="${index}" data-item-field="foodId">${knownFoodOptions}</select></label>`;
      const manualFields = item.manual || !item.foodId
        ? `<label class="field-label">Nome do alimento<input type="text" maxlength="80" data-item-index="${index}" data-item-field="name" value="${escapeHtml(item.name)}" placeholder="Descreva o alimento" required></label>
           <div class="field-row"><label class="field-label">Mínimo (kcal)<input type="number" min="0" max="5000" step="1" data-item-index="${index}" data-item-field="kcalMin" value="${item.kcalMin != null && Number.isFinite(Number(item.kcalMin)) ? item.kcalMin : ""}" required></label>
           <label class="field-label">Máximo (kcal)<input type="number" min="0" max="5000" step="1" data-item-index="${index}" data-item-field="kcalMax" value="${item.kcalMax != null && Number.isFinite(Number(item.kcalMax)) ? item.kcalMax : ""}" required></label></div>`
        : `<p class="estimate-source">Base local simplificada · faixa aproximada por porção</p>`;
      return `<article class="ingredient-row" data-ingredient-row="${index}">
        ${foodField}
        ${manualFields}
        <label class="field-label">Quantidade (${state.settings.unit === "imperial" ? "oz" : "g"})
          <input type="number" min="0.1" max="5000" step="any" inputmode="decimal" data-item-index="${index}" data-item-field="grams" value="${displayGramsInput(item.grams)}" placeholder="Informe a quantidade" required>
        </label>
        <p class="ingredient-range" data-range-label="${index}">${ingredientRangeText(item)}</p>
        <button type="button" class="button-link button-danger" data-action="remove-draft-item" data-index="${index}">Remover alimento</button>
      </article>`;
    }).join("");
  }

  function renderRegister() {
    const hasCategory = Boolean(registration.category);
    const draft = registration.draft;
    const totals = draft ? draftTotals(draft) : null;
    const ready = Boolean(draft && draft.length && draft.every(draftReady) && !registration.needsReanalysis);
    const description = registration.description || "";
    return `<section class="page-heading"><p class="eyebrow">REGISTRO ALIMENTAR</p><h1>Registrar refeição</h1><p class="muted">Escolha a refeição primeiro. Você revisa as estimativas antes de salvar.</p></section>
      <section class="step-card">
        <div class="step-heading"><span class="step-number">1</span><div><span class="eyebrow">AGORA</span><h2>Qual refeição você está fazendo?</h2></div></div>
        ${renderCategoryButtons(registration.category)}
      </section>
      ${hasCategory ? `<section class="step-card">
        <div class="step-heading"><span class="step-number">2</span><div><span class="eyebrow">DESCREVA</span><h2>O que você comeu?</h2></div></div>
        <form id="analysis-form">
          <label class="field-label" for="meal-description">Alimentos, quantidades e preparo se souber</label>
          <textarea id="meal-description" name="description" rows="4" maxlength="500" placeholder="Ex.: 150 g de arroz, 100 g de feijão e 200 g de frango grelhado" required>${escapeHtml(description)}</textarea>
          <p class="field-help">A estimativa usa uma base local aproximada, não uma IA. Se faltarem quantidades ou o alimento não estiver na base, você poderá completar os dados manualmente.</p>
          <button type="submit" class="button button-secondary">${draft ? "Atualizar estimativa" : "Estimar refeição"}</button>
        </form>
        ${registration.error ? `<p class="form-error-inline" role="alert">${escapeHtml(registration.error)}</p>` : ""}
      </section>` : ""}
      ${draft ? `<section class="step-card review-card">
        <div class="step-heading"><span class="step-number">3</span><div><span class="eyebrow">REVISE ANTES DE SALVAR</span><h2>Sua refeição</h2></div></div>
        <p class="field-help">Confira o alimento, corrija a quantidade e informe uma faixa manual quando não houver referência local. Os intervalos representam aproximações, não valores exatos.</p>
        <div id="draft-items" class="ingredient-list">${renderDraftItems(draft)}</div>
        <button type="button" class="button-link add-item-button" data-action="add-manual-item">＋ Adicionar alimento</button>
        <div class="draft-total"><span>Total aproximado</span><strong id="draft-total">${formatRange(totals.min, totals.max)}</strong></div>
        <p id="draft-warning" class="form-error-inline" role="status">${ready ? "Revise os itens. Ao confirmar, o total do dia será atualizado." : "Informe as quantidades e, para alimentos sem referência, uma faixa calórica plausível antes de confirmar."}</p>
        <button type="button" class="button button-primary button-full" data-action="confirm-meal" ${ready ? "" : "disabled"}>${registration.editing ? "Salvar alterações" : "Confirmar e registrar"}</button>
      </section>` : ""}
      <p class="disclaimer">A base local não substitui tabelas completas, rótulos ou aconselhamento profissional. Não use este app para diagnosticar condições ou tratar alergias.</p>`;
  }

  function datesForHistory(count) {
    return Array.from({ length: count }, (_, index) => dateKeyOffset(index - (count - 1)));
  }

  function averageOnRecordedDays(keys) {
    const totals = keys.map((key) => ({ key, ...rangeOfDay(key) })).filter((record) => getDay(record.key).meals.length > 0);
    if (!totals.length) return null;
    return {
      min: totals.reduce((sum, record) => sum + record.min, 0) / totals.length,
      max: totals.reduce((sum, record) => sum + record.max, 0) / totals.length,
      days: totals.length
    };
  }

  function renderDailyBars(keys) {
    const records = keys.map((key) => ({ key, ...rangeOfDay(key), count: getDay(key).meals.length }));
    const targetValues = records.filter((record) => record.count).map((record) => getDay(record.key))
      .filter((day) => Number.isFinite(day.goalMin) && Number.isFinite(day.goalMax))
      .map((day) => (day.goalMin + day.goalMax) / 2);
    const max = Math.max(500, ...records.map((record) => (record.min + record.max) / 2), ...targetValues);
    return `<div class="chart-bars" role="img" aria-label="Consumo calórico estimado dos últimos sete dias; traços indicam o ponto médio da meta nos dias registrados">${records.map((record) => {
      const value = (record.min + record.max) / 2;
      const height = record.count ? Math.max(5, Math.round(value / max * 100)) : 3;
      const date = dateFromKey(record.key);
      const day = getDay(record.key);
      const target = record.count && Number.isFinite(day.goalMin) && Number.isFinite(day.goalMax) ? (day.goalMin + day.goalMax) / 2 : null;
      const targetHeight = target === null ? null : Math.max(0, Math.min(100, target / max * 100));
      const targetTitle = target === null ? "" : ` · Meta do dia: ${formatRange(day.goalMin, day.goalMax)}`;
      return `<div class="chart-column" title="${record.count ? `${formatRange(record.min, record.max)} em ${formatDate(date, { day: "numeric", month: "short" })}${targetTitle}` : "Sem registro"}">
        <div class="chart-bar-track"><span class="${record.count ? "" : "bar-empty"}" style="height:${height}%"></span>${targetHeight === null ? "" : `<i class="chart-target-marker" style="bottom:${targetHeight}%"></i>`}</div>
        <span class="chart-label">${formatDate(date, { weekday: "narrow" })}</span>
      </div>`;
    }).join("")}</div>`;
  }

  function renderWeightChart(weightHistory) {
    const records = (weightHistory || []).slice(-8);
    if (records.length < 2) return `<div class="empty-inline"><p>Registre pesos em dias diferentes no perfil para visualizar a tendência.</p></div>`;
    const weights = records.map((entry) => Number(entry.kg)).filter(Number.isFinite);
    if (weights.length < 2) return `<div class="empty-inline"><p>Ainda não há dados suficientes para o gráfico.</p></div>`;
    const min = Math.min(...weights);
    const max = Math.max(...weights);
    const spread = Math.max(1, max - min);
    const points = records.map((entry, index) => {
      const x = 10 + index * 280 / Math.max(1, records.length - 1);
      const y = 90 - ((Number(entry.kg) - min) / spread) * 65;
      return `${x},${y}`;
    }).join(" ");
    const circles = records.map((entry, index) => {
      const x = 10 + index * 280 / Math.max(1, records.length - 1);
      const y = 90 - ((Number(entry.kg) - min) / spread) * 65;
      return `<circle cx="${x}" cy="${y}" r="3.5"><title>${displayWeight(Number(entry.kg))} · ${escapeHtml(entry.date)}</title></circle>`;
    }).join("");
    return `<svg class="weight-chart" viewBox="0 0 300 110" role="img" aria-label="Registro de peso ao longo do tempo"><polyline points="${points}"></polyline>${circles}</svg>
      <div class="weight-chart-labels"><span>${displayWeight(min)}</span><span>${displayWeight(max)}</span></div>`;
  }

  function renderHistoryRecord(key) {
    const day = getDay(key);
    const total = rangeOfDay(key);
    const dateLabel = key === todayKey() ? "Hoje" : formatDate(dateFromKey(key), { weekday: "long", day: "numeric", month: "long" });
    const target = Number.isFinite(day.goalMin) && Number.isFinite(day.goalMax)
      ? { min: day.goalMin, max: day.goalMax }
      : null;
    const targetLabel = target ? ` · Meta naquele dia: ${formatRange(target.min, target.max)}` : "";
    return `<details class="history-day" ${key === todayKey() ? "open" : ""}>
      <summary><span><strong>${escapeHtml(dateLabel)}</strong><small>${day.meals.length} ${day.meals.length === 1 ? "refeição" : "refeições"}${escapeHtml(targetLabel)}</small></span><strong>${day.meals.length ? formatRange(total.min, total.max) : "Sem registros"}</strong></summary>
      <div class="meal-stack">${day.meals.length ? day.meals.slice().sort((a, b) => a.loggedAt - b.loggedAt).map((meal) => renderMealCard(meal, key, true)).join("") : `<p class="muted small">Nenhuma refeição registrada nesta data.</p>`}</div>
    </details>`;
  }

  function renderProgress() {
    const today = todayKey();
    const consumed = rangeOfDay(today);
    const target = goalRange();
    const weekKeys = datesForHistory(7);
    const monthKeys = datesForHistory(30);
    const weekAverage = averageOnRecordedDays(weekKeys);
    const monthAverage = averageOnRecordedDays(monthKeys);
    const weights = state.profile ? state.profile.weightHistory || [] : [];
    const history = datesForHistory(7).reverse();
    const progress = target ? Math.round((consumed.min + consumed.max) / (target.min + target.max) * 100) : 0;
    return `<section class="page-heading"><p class="eyebrow">ACOMPANHAMENTO</p><h1>Meu progresso</h1><p class="muted">Histórico e tendências com estimativas, sem julgamentos.</p></section>
      <section class="daily-card progress-today">
        <span class="eyebrow">HOJE</span><h2>${formatRange(consumed.min, consumed.max)} consumidas</h2>
        <p>${target ? `Meta atual: ${formatRange(target.min, target.max)} · ${Math.max(0, progress)}% aproximados` : "Defina uma meta no perfil para comparar seu consumo."}</p>
        <div class="progress-track ${progress >= 100 ? "progress-over" : progress >= 80 ? "progress-near" : "progress-ok"}" role="progressbar" aria-label="Progresso diário aproximado" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, progress)}"><span style="width:${Math.min(100, progress)}%"></span></div>
      </section>
      <section class="soft-card">
        <div class="section-heading"><div><p class="eyebrow">ÚLTIMOS SETE DIAS</p><h2>Consumo diário</h2></div></div>
        ${renderDailyBars(weekKeys)}
        <p class="chart-footnote">Colunas = consumo aproximado; traço = ponto médio da meta daquele dia. Dias sem registro não entram na média.</p>
      </section>
      <div class="average-grid">
        <section class="average-card"><span class="eyebrow">MÉDIA SEMANAL</span><strong>${weekAverage ? formatRange(weekAverage.min, weekAverage.max) : "—"}</strong><p>${weekAverage ? `Em ${weekAverage.days} dia(s) com registro.` : "Sem registros suficientes."}</p></section>
        <section class="average-card"><span class="eyebrow">MÉDIA MENSAL</span><strong>${monthAverage ? formatRange(monthAverage.min, monthAverage.max) : "—"}</strong><p>${monthAverage ? `Em ${monthAverage.days} dia(s) com registro.` : "Sem registros suficientes."}</p></section>
      </div>
      <section class="soft-card">
        <div class="section-heading"><div><p class="eyebrow">EVOLUÇÃO</p><h2>Peso registrado</h2></div><a href="#/profile" class="button-link">Atualizar</a></div>
        ${renderWeightChart(weights)}
        <p class="chart-footnote">Variações diárias podem refletir hidratação e outros fatores; não representam, isoladamente, mudanças definitivas de gordura corporal.</p>
      </section>
      <section class="section-block">
        <div class="section-heading"><div><p class="eyebrow">REGISTROS ANTERIORES</p><h2>Últimos dias</h2></div></div>
        <div class="history-list">${history.map(renderHistoryRecord).join("")}</div>
      </section>
      <p class="disclaimer">As metas e calorias são estimativas. O gráfico compara cada dia registrado com o ponto médio da meta salva para aquele dia.</p>`;
  }

  function fieldValue(profile, field, fallback) {
    return profile && profile[field] != null ? profile[field] : fallback;
  }

  function renderProfile() {
    const profile = state.profile || {};
    const metric = state.settings.unit === "metric";
    const age = fieldValue(profile, "age", "");
    const weight = displayWeightInput(Number(profile.weightKg));
    const height = displayHeightInput(Number(profile.heightCm));
    const storedGoalMin = Number.isFinite(Number(profile.goalMin)) ? Number(profile.goalMin) : loaded.legacyGoal;
    const storedGoalMax = Number.isFinite(Number(profile.goalMax)) ? Number(profile.goalMax) : storedGoalMin;
    const center = storedGoalMin ? Math.round((storedGoalMin + storedGoalMax) / 2) : "";
    const tolerance = storedGoalMin ? Math.round((storedGoalMax - storedGoalMin) / 2) : 0;
    const autoPreview = profile.goalMode === "estimated" && storedGoalMin > 0
      ? `<div class="estimate-preview"><strong>Faixa salva: ${formatRange(storedGoalMin, storedGoalMax)}</strong><p>Uma nova estimativa é calculada ao salvar com o objetivo e os dados atuais.</p></div>`
      : "";
    return `<section class="page-heading"><p class="eyebrow">SEU PERFIL</p><h1>Meu perfil</h1><p class="muted">Os dados são opcionais para acompanhamento, ficam neste navegador e não são enviados a um servidor.</p></section>
      <form id="profile-form" class="form-stack">
        <section class="soft-card form-section">
          <div class="step-heading"><span class="step-number">1</span><div><span class="eyebrow">DADOS BÁSICOS</span><h2>Sobre você</h2></div></div>
          <label class="field-label">Nome ou apelido<input name="name" maxlength="50" value="${escapeHtml(fieldValue(profile, "name", ""))}" placeholder="Como prefere ser chamado?"></label>
          <div class="field-row">
            <label class="field-label">Idade (anos)<input name="age" type="number" min="1" max="120" value="${escapeHtml(age)}" required></label>
            <label class="field-label">Sexo biológico usado pela fórmula<select name="sex"><option value="">Não informado</option><option value="female" ${profile.sex === "female" ? "selected" : ""}>Feminino</option><option value="male" ${profile.sex === "male" ? "selected" : ""}>Masculino</option></select></label>
          </div>
          <div class="field-row">
            <label class="field-label">Peso atual (${metric ? "kg" : "lb"})<input name="weight" type="number" min="${metric ? "35" : "77"}" max="${metric ? "300" : "661"}" step="0.1" value="${escapeHtml(weight)}" required></label>
            <label class="field-label">Altura (${metric ? "cm" : "in"})<input name="height" type="number" min="${metric ? "130" : "51"}" max="${metric ? "230" : "91"}" step="0.1" value="${escapeHtml(height)}" required></label>
          </div>
          <div class="field-row">
            <label class="field-label">Atividade física<select name="activity" required>
              <option value="1.2" ${String(profile.activity || "1.2") === "1.2" ? "selected" : ""}>Sedentário</option>
              <option value="1.375" ${String(profile.activity) === "1.375" ? "selected" : ""}>Levemente ativo</option>
              <option value="1.55" ${String(profile.activity) === "1.55" ? "selected" : ""}>Moderadamente ativo</option>
              <option value="1.725" ${String(profile.activity) === "1.725" ? "selected" : ""}>Muito ativo</option>
              <option value="1.9" ${String(profile.activity) === "1.9" ? "selected" : ""}>Extremamente ativo</option>
            </select></label>
            <label class="field-label">Objetivo<select name="objective" required>
              <option value="loss" ${profile.objective === "loss" ? "selected" : ""}>Emagrecimento gradual</option>
              <option value="maintain" ${!profile.objective || profile.objective === "maintain" ? "selected" : ""}>Manutenção</option>
              <option value="gain" ${profile.objective === "gain" ? "selected" : ""}>Ganho de peso</option>
              <option value="muscle" ${profile.objective === "muscle" ? "selected" : ""}>Ganho de massa muscular</option>
            </select></label>
          </div>
        </section>

        <section class="soft-card form-section">
          <div class="step-heading"><span class="step-number">2</span><div><span class="eyebrow">META CALÓRICA</span><h2>Como definir sua faixa?</h2></div></div>
          <label class="field-label">Opção<select id="goal-mode" name="goalMode">
            <option value="manual" ${profile.goalMode !== "estimated" ? "selected" : ""}>Já sei minha meta</option>
            <option value="estimated" ${profile.goalMode === "estimated" ? "selected" : ""}>Calcular uma estimativa</option>
          </select></label>
          <div id="manual-goal-fields" class="goal-fields" ${profile.goalMode === "estimated" ? "hidden" : ""}>
            <div class="field-row">
              <label class="field-label">Meta central (kcal/dia)<input name="manualGoal" type="number" min="500" max="10000" step="10" value="${center}" ${profile.goalMode === "estimated" ? "disabled" : "required"}></label>
              <label class="field-label">Margem (+/− kcal)<input name="tolerance" type="number" min="0" max="1000" step="10" value="${tolerance}" ${profile.goalMode === "estimated" ? "disabled" : "required"}></label>
            </div>
            <p class="field-help">Exemplo: 2.200 kcal com margem de 100 configura a faixa de 2.100–2.300 kcal.</p>
          </div>
          <div id="estimated-goal-fields" class="goal-fields" ${profile.goalMode !== "estimated" ? "hidden" : ""}>
            <p class="field-help">Estimativa simplificada por Mifflin–St Jeor; objetivo e atividade influenciam a faixa. Não é prescrição clínica.</p>
            <button type="button" class="button button-secondary" data-action="calculate-profile-goal">Calcular faixa estimada</button>
            <div id="profile-estimate-result" class="estimate-preview">${autoPreview || "Calcule para ver TMB, gasto diário e faixa sugerida."}</div>
            <p class="field-help">Você também pode selecionar “Já sei minha meta” para personalizar uma faixa própria.</p>
          </div>
          <p id="profile-error" class="form-error-inline" role="alert"></p>
        </section>

        <section class="soft-card form-section">
          <div class="step-heading"><span class="step-number">3</span><div><span class="eyebrow">PREFERÊNCIAS E CONTEXTO</span><h2>Alimentação</h2></div></div>
          <fieldset class="check-grid"><legend>Restrições ou padrões alimentares</legend>
            ${[
              ["lactose", "Lactose"],
              ["gluten", "Glúten"],
              ["vegetarian", "Vegetarianismo"],
              ["vegan", "Veganismo"],
              ["other", "Outra"]
            ].map(([value, label]) => `<label class="check-option"><input type="checkbox" name="restriction" value="${value}" ${(profile.restrictions || []).includes(value) ? "checked" : ""}><span>${label}</span></label>`).join("")}
          </fieldset>
          <label class="field-label">Outras restrições<input name="otherRestrictions" maxlength="160" value="${escapeHtml(fieldValue(profile, "otherRestrictions", ""))}" placeholder="Opcional"></label>
          <label class="field-label">Alergias alimentares<input name="allergies" maxlength="180" value="${escapeHtml(fieldValue(profile, "allergies", ""))}" placeholder="Opcional"></label>
          <label class="field-label">Condições de saúde que possam influenciar a alimentação<textarea name="healthConditions" rows="2" maxlength="240" placeholder="Opcional; não será usado para diagnóstico">${escapeHtml(fieldValue(profile, "healthConditions", ""))}</textarea></label>
          <div class="field-row check-row">
            <label class="check-option"><input type="checkbox" name="pregnant" ${profile.pregnant ? "checked" : ""}><span>Estou grávida</span></label>
            <label class="check-option"><input type="checkbox" name="lactating" ${profile.lactating ? "checked" : ""}><span>Estou amamentando</span></label>
          </div>
          <label class="field-label">Observações sobre alimentação<textarea name="notes" rows="2" maxlength="240" placeholder="Opcional">${escapeHtml(fieldValue(profile, "notes", ""))}</textarea></label>
        </section>
        <button type="submit" class="button button-primary button-full">Salvar perfil e meta</button>
      </form>
      <section class="soft-card settings-link-card"><div><p class="eyebrow">PREFERÊNCIAS DO APLICATIVO</p><h2>Horários e lembretes</h2><p class="muted">Ajuste intervalos, notificações e aparência.</p></div><a href="#/settings" class="button button-secondary">Abrir configurações</a></section>
      <p class="disclaimer">A meta automática não é calculada para menores de 18 anos, gestação, amamentação ou condições de saúde informadas. Nesses casos, use orientação profissional. A fórmula é apenas uma estimativa.</p>`;
  }

  function renderSettings() {
    const settings = state.settings;
    return `<section class="page-heading"><p class="eyebrow">PREFERÊNCIAS</p><h1>Configurações</h1><p class="muted">Lembretes são opcionais e não substituem sinais de fome ou orientação profissional.</p></section>
      <form id="settings-form" class="form-stack">
        <section class="soft-card form-section">
          <div class="step-heading"><span class="step-number">◷</span><div><span class="eyebrow">LEMBRETES</span><h2>Rotina de refeições</h2></div></div>
          <label class="check-option wide-check"><input name="remindersEnabled" type="checkbox" ${settings.remindersEnabled ? "checked" : ""}><span>Ativar timer de rotina no aplicativo</span></label>
          <p class="field-help">O horário previsto fica salvo e a contagem se ajusta ao voltar ao app. Notificações do navegador exigem permissão e o aplicativo aberto; não há serviço em segundo plano, então não são garantidas com a aba fechada.</p>
          <label class="check-option wide-check"><input name="notificationsEnabled" type="checkbox" ${settings.notificationsEnabled ? "checked" : ""} ${!("Notification" in window) || Notification.permission !== "granted" ? "disabled" : ""}><span>Mostrar notificações quando o navegador permitir</span></label>
          <div class="settings-grid">${mealOrder.map((category) => `<div class="schedule-row">
            <strong>${escapeHtml(mealNames[category])}</strong>
            <label class="field-label">Horário habitual<input type="time" name="schedule-${category}" value="${escapeHtml(settings.schedule[category])}"></label>
            <label class="field-label">Intervalo depois (h)<input type="number" name="interval-${category}" min="0.5" max="12" step="0.5" value="${escapeHtml(settings.intervals[category])}"></label>
          </div>`).join("")}</div>
          <div class="notification-controls">
            <p id="notification-status" class="field-help">${notificationStatusText()}</p>
            <button type="button" class="button button-secondary" data-action="request-notifications">Ativar notificações do navegador</button>
          </div>
        </section>
        <section class="soft-card form-section">
          <div class="step-heading"><span class="step-number">◐</span><div><span class="eyebrow">APARÊNCIA E UNIDADES</span><h2>Preferências de interface</h2></div></div>
          <label class="field-label">Tema<select name="theme"><option value="system" ${settings.theme === "system" ? "selected" : ""}>Seguir sistema</option><option value="light" ${settings.theme === "light" ? "selected" : ""}>Claro</option><option value="dark" ${settings.theme === "dark" ? "selected" : ""}>Escuro</option></select></label>
          <label class="field-label">Unidades de peso e altura<select name="unit"><option value="metric" ${settings.unit === "metric" ? "selected" : ""}>Métricas (kg, cm, g)</option><option value="imperial" ${settings.unit === "imperial" ? "selected" : ""}>Imperiais (lb, in, oz)</option></select></label>
        </section>
        <button type="submit" class="button button-primary button-full">Salvar configurações</button>
      </form>`;
  }

  function notificationStatusText() {
    if (!("Notification" in window)) return "Este navegador não oferece notificações. O timer ainda pode ser consultado no app.";
    if (Notification.permission === "granted") return "Permissão concedida. Um aviso pode aparecer enquanto o app estiver aberto.";
    if (Notification.permission === "denied") return "Permissão bloqueada pelo navegador. Altere-a nas configurações do site para tentar novamente.";
    return "Permissão ainda não solicitada. A decisão será pedida somente ao tocar no botão.";
  }

  function render() {
    route = activeRoute();
    applyTheme();
    updateTodayDate();
    setNavigation();
    if (route === "register") content.innerHTML = renderRegister();
    else if (route === "progress") content.innerHTML = renderProgress();
    else if (route === "profile") content.innerHTML = renderProfile();
    else if (route === "settings") content.innerHTML = renderSettings();
    else renderDashboard();
    if (loaded.error && !state._storageWarningShown) {
      showToast(loaded.error);
      state._storageWarningShown = true;
    }
  }

  function parseProfileForm(form) {
    const data = new FormData(form);
    const imperial = state.settings.unit === "imperial";
    const weightValue = Number(data.get("weight"));
    const heightValue = Number(data.get("height"));
    return {
      id: state.profile ? state.profile.id : `local-${Date.now()}`,
      name: String(data.get("name") || "").trim(),
      age: Number(data.get("age")),
      sex: String(data.get("sex") || ""),
      weightKg: imperial ? weightValue / 2.20462 : weightValue,
      heightCm: imperial ? heightValue * 2.54 : heightValue,
      activity: Number(data.get("activity")),
      objective: String(data.get("objective") || "maintain"),
      goalMode: String(data.get("goalMode") || "manual"),
      restrictions: Array.from(form.querySelectorAll('input[name="restriction"]:checked')).map((input) => input.value),
      otherRestrictions: String(data.get("otherRestrictions") || "").trim(),
      allergies: String(data.get("allergies") || "").trim(),
      healthConditions: String(data.get("healthConditions") || "").trim(),
      pregnant: data.get("pregnant") === "on",
      lactating: data.get("lactating") === "on",
      notes: String(data.get("notes") || "").trim(),
      weightHistory: state.profile ? state.profile.weightHistory || [] : []
    };
  }

  function addWeightHistory(profile) {
    const history = profile.weightHistory.slice();
    const key = todayKey();
    const existing = history.findIndex((entry) => entry.date === key);
    const entry = { date: key, kg: Math.round(profile.weightKg * 10) / 10 };
    if (existing >= 0) history[existing] = entry;
    else if (!history.length || Number(history[history.length - 1].kg) !== entry.kg) history.push(entry);
    profile.weightHistory = history.slice(-100);
  }

  function saveProfile(form) {
    const profile = parseProfileForm(form);
    const error = document.querySelector("#profile-error");
    if (!Number.isFinite(profile.age) || !Number.isFinite(profile.weightKg) || !Number.isFinite(profile.heightCm)) {
      error.textContent = "Confira idade, peso e altura.";
      return;
    }
    if (profile.goalMode === "estimated") {
      const estimate = nutrition.estimateTarget(profile);
      if (estimate.error) {
        error.textContent = estimate.error;
        return;
      }
      profile.goalMin = estimate.min;
      profile.goalMax = estimate.max;
      profile.bmr = estimate.bmr;
      profile.tdee = estimate.tdee;
    } else {
      const data = new FormData(form);
      const center = Number(data.get("manualGoal"));
      const tolerance = Number(data.get("tolerance"));
      const min = center - tolerance;
      const max = center + tolerance;
      if (!Number.isFinite(center) || !Number.isFinite(tolerance) || center < 500 || center > 10000 || tolerance < 0 || tolerance > 1000 || min < 500 || max > 10000) {
        error.textContent = "Informe uma meta e margem válidas; a faixa deve ficar entre 500 e 10.000 kcal.";
        return;
      }
      profile.goalMin = min;
      profile.goalMax = max;
      profile.bmr = null;
      profile.tdee = null;
    }
    addWeightHistory(profile);
    const isFirstProfile = !state.profile;
    state.profile = profile;
    const today = state.days[todayKey()];
    if (today && today.meals.length) {
      today.goalMin = profile.goalMin;
      today.goalMax = profile.goalMax;
    }
    persist("Perfil salvo neste navegador.");
    if (isFirstProfile) goTo("dashboard");
    else render();
  }

  function profileEstimateFromForm(form) {
    const profile = parseProfileForm(form);
    return nutrition.estimateTarget(profile);
  }

  function showProfileEstimate() {
    const form = document.querySelector("#profile-form");
    const output = document.querySelector("#profile-estimate-result");
    const estimate = profileEstimateFromForm(form);
    suggestedRange = estimate.error ? null : estimate;
    if (estimate.error) {
      output.innerHTML = `<span class="error-text">${escapeHtml(estimate.error)}</span>`;
      return;
    }
    output.innerHTML = `<strong>Faixa sugerida: ${formatRange(estimate.min, estimate.max)}</strong><p>TMB estimada: ${formatKcal(estimate.bmr)} kcal/dia · gasto total estimado: ${formatKcal(estimate.tdee)} kcal/dia.</p><button type="button" class="button-link" data-action="use-estimated-range">Usar esta faixa como meta manual</button>`;
  }

  function useEstimatedRange() {
    if (!suggestedRange) return;
    const form = document.querySelector("#profile-form");
    form.elements.goalMode.value = "manual";
    form.elements.manualGoal.value = Math.round((suggestedRange.min + suggestedRange.max) / 2);
    form.elements.tolerance.value = Math.round((suggestedRange.max - suggestedRange.min) / 2);
    document.querySelector("#manual-goal-fields").hidden = false;
    document.querySelector("#estimated-goal-fields").hidden = true;
    showToast("Faixa copiada. Você pode ajustar a meta central e a margem antes de salvar.");
  }

  function refreshDraftSummary() {
    if (!registration.draft) return;
    const items = registration.draft;
    const totals = draftTotals(items);
    const ready = items.length > 0 && items.every(draftReady) && !registration.needsReanalysis;
    const total = document.querySelector("#draft-total");
    const warning = document.querySelector("#draft-warning");
    const confirmButton = document.querySelector('[data-action="confirm-meal"]');
    if (total) total.textContent = formatRange(totals.min, totals.max);
    if (warning) warning.textContent = ready
      ? "Revise os itens. Ao confirmar, o total do dia será atualizado."
      : "Informe as quantidades e, para alimentos sem referência, uma faixa calórica plausível antes de confirmar.";
    if (confirmButton) confirmButton.disabled = !ready;
    items.forEach((item, index) => {
      const label = document.querySelector(`[data-range-label="${index}"]`);
      if (label) label.textContent = ingredientRangeText(item);
    });
  }

  function handleDraftInput(target) {
    const index = Number(target.dataset.itemIndex);
    const item = registration.draft && registration.draft[index];
    if (!item) return;
    const field = target.dataset.itemField;
    if (field === "grams") item.grams = gramsFromDisplay(target.value);
    else if (field === "kcalMin" || field === "kcalMax") item[field] = target.value === "" ? null : Number(target.value);
    else if (field === "name") item.name = target.value;
    refreshDraftSummary();
  }

  function changeDraftFood(target) {
    const index = Number(target.dataset.itemIndex);
    const item = registration.draft && registration.draft[index];
    if (!item) return;
    if (target.value === "manual") {
      registration.draft[index] = { foodId: null, name: "", grams: null, kcalMin: null, kcalMax: null, manual: true };
    } else {
      const food = nutrition.foods.find((entry) => entry.id === target.value);
      if (!food) return;
      registration.draft[index] = { foodId: food.id, name: food.name, grams: null, kcalMin: null, kcalMax: null, manual: false };
    }
    render();
  }

  function confirmMeal() {
    if (!registration.draft || !registration.draft.length || registration.needsReanalysis || !registration.draft.every(draftReady)) {
      showToast("Complete os alimentos e quantidades antes de confirmar.");
      return;
    }
    const loggedAt = Date.now();
    const date = registration.editing ? registration.editing.date : todayKey();
    if (!state.days[date]) {
      const target = goalRange();
      state.days[date] = { meals: [] };
      if (target) {
        state.days[date].goalMin = target.min;
        state.days[date].goalMax = target.max;
      }
    }
    const items = registration.draft.map((item) => {
      const range = nutrition.rangeForItem(item);
      return { ...item, grams: Number(item.grams), kcalMin: range.min, kcalMax: range.max };
    });
    const totals = draftTotals(items);
    if (registration.editing) {
      const meals = state.days[date].meals;
      const position = meals.findIndex((meal) => meal.id === registration.editing.id);
      if (position < 0) {
        showToast("Este registro não foi encontrado. Atualize a página e tente novamente.");
        registration.editing = null;
        return;
      }
      meals[position] = {
        ...meals[position],
        category: registration.category,
        description: registration.description,
        items,
        totalMin: totals.min,
        totalMax: totals.max,
        updatedAt: loggedAt
      };
      registration = { category: null, description: "", draft: null, error: "", editing: null, needsReanalysis: false };
      persist("Refeição atualizada.");
      goTo(date === todayKey() ? "dashboard" : "progress");
      return;
    }

    const day = state.days[date];
    const meal = {
      id: `meal-${loggedAt}-${Math.random().toString(36).slice(2, 8)}`,
      category: registration.category,
      description: registration.description,
      items,
      totalMin: totals.min,
      totalMax: totals.max,
      loggedAt
    };
    day.meals.push(meal);
    startTimer(meal.category, loggedAt, day.meals);
    registration = { category: null, description: "", draft: null, error: "", editing: null, needsReanalysis: false };
    persist("Refeição registrada. O consumo de hoje foi atualizado.");
    goTo("dashboard");
  }

  function editMeal(date, id) {
    const meal = getDay(date).meals.find((entry) => entry.id === id);
    if (!meal) {
      showToast("Não foi possível localizar essa refeição.");
      return;
    }
    registration = {
      category: meal.category,
      description: meal.description,
      draft: meal.items.map((item) => ({ ...item })),
      error: "",
      editing: { date, id },
      needsReanalysis: false
    };
    goTo("register");
  }

  function deleteMeal(date, id) {
    const day = state.days[date];
    if (!day) return;
    const meal = day.meals.find((entry) => entry.id === id);
    if (!meal || !window.confirm(`Excluir o registro de ${mealNames[meal.category] || "refeição"}?`)) return;
    day.meals = day.meals.filter((entry) => entry.id !== id);
    persist("Registro removido.");
    render();
  }

  function handleAnalysis(form) {
    const data = new FormData(form);
    const description = String(data.get("description") || "").trim();
    if (!description) {
      registration.error = "Descreva os alimentos para estimar a refeição.";
      render();
      return;
    }
    registration.description = description;
    registration.draft = nutrition.parseMealDescription(description);
    registration.error = "";
    registration.needsReanalysis = false;
    render();
  }

  function handleSettingsSave(form) {
    const data = new FormData(form);
    const schedule = {};
    const intervals = {};
    for (const category of mealOrder) {
      schedule[category] = String(data.get(`schedule-${category}`) || "12:00");
      const interval = Number(data.get(`interval-${category}`));
      if (!Number.isFinite(interval) || interval < 0.5 || interval > 12) {
        showToast(`Informe um intervalo entre 0,5 e 12 horas para ${mealNames[category].toLocaleLowerCase("pt-BR")}.`);
        return;
      }
      intervals[category] = interval;
    }
    state.settings = {
      ...state.settings,
      remindersEnabled: data.get("remindersEnabled") === "on",
      notificationsEnabled: data.get("notificationsEnabled") === "on" && "Notification" in window && Notification.permission === "granted",
      theme: String(data.get("theme") || "system"),
      unit: String(data.get("unit") || "metric"),
      schedule,
      intervals
    };
    if (!state.settings.remindersEnabled && state.timer) {
      state.timer.active = false;
      state.timer.paused = false;
    }
    applyTheme();
    persist("Configurações salvas.");
    render();
  }

  async function requestNotifications() {
    if (!("Notification" in window)) {
      showToast("Este navegador não oferece notificações. O timer continua disponível dentro do aplicativo.");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      state.settings.notificationsEnabled = permission === "granted";
      persist(permission === "granted" ? "Notificações ativadas quando o aplicativo estiver aberto." : "Notificações não foram autorizadas.");
      render();
    } catch (error) {
      showToast("Não foi possível solicitar permissão de notificações neste navegador.");
    }
  }

  function timerAction(action) {
    if (!state.timer) return;
    if (action === "timer-pause" && !state.timer.paused) {
      state.timer.remainingMs = timerRemaining();
      state.timer.paused = true;
    } else if (action === "timer-resume" && state.timer.paused) {
      state.timer.nextAt = Date.now() + Math.max(0, state.timer.remainingMs || 0);
      state.timer.remainingMs = null;
      state.timer.paused = false;
      state.timer.fired = false;
    } else if (action === "timer-postpone") {
      state.timer.nextAt = Date.now() + 15 * 60 * 1000;
      state.timer.remainingMs = null;
      state.timer.paused = false;
      state.timer.fired = false;
      showToast("Lembrete adiado por 15 minutos.");
    } else if (action === "timer-ignore") {
      state.timer.active = false;
      state.timer.paused = false;
      state.timer.fired = true;
      showToast("Lembrete ignorado. Siga sua rotina e sinais de fome.");
    } else if (action === "timer-register") {
      registration = { category: state.timer.category, description: "", draft: null, error: "", editing: null, needsReanalysis: false };
      goTo("register");
      return;
    }
    persist();
    render();
  }

  function handleClick(event) {
    const categoryButton = event.target.closest("[data-category]");
    if (categoryButton) {
      registration.category = categoryButton.dataset.category;
      registration.error = "";
      render();
      return;
    }
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    if (action === "calculate-profile-goal") showProfileEstimate();
    else if (action === "use-estimated-range") useEstimatedRange();
    else if (action === "add-manual-item") {
      registration.draft.push({ foodId: null, name: "", grams: null, kcalMin: null, kcalMax: null, manual: true });
      render();
    } else if (action === "remove-draft-item") {
      registration.draft.splice(Number(button.dataset.index), 1);
      render();
    } else if (action === "confirm-meal") confirmMeal();
    else if (action === "edit-meal") editMeal(button.dataset.date, button.dataset.id);
    else if (action === "delete-meal") deleteMeal(button.dataset.date, button.dataset.id);
    else if (action.startsWith("timer-")) timerAction(action);
    else if (action === "request-notifications") requestNotifications();
  }

  content.addEventListener("click", handleClick);
  content.addEventListener("input", (event) => {
    if (event.target.dataset.itemField) handleDraftInput(event.target);
    if (event.target.id === "meal-description" && registration.draft) {
      registration.needsReanalysis = event.target.value.trim() !== registration.description;
      const confirmButton = document.querySelector('[data-action="confirm-meal"]');
      const warning = document.querySelector("#draft-warning");
      if (confirmButton) confirmButton.disabled = registration.needsReanalysis || !registration.draft.every(draftReady);
      if (warning) warning.textContent = registration.needsReanalysis
        ? "A descrição mudou. Atualize a estimativa antes de confirmar."
        : registration.draft.every(draftReady)
          ? "Revise os itens. Ao confirmar, o total do dia será atualizado."
          : "Informe as quantidades e, para alimentos sem referência, uma faixa calórica plausível antes de confirmar.";
    }
  });
  content.addEventListener("change", (event) => {
    if (event.target.dataset.itemField === "foodId") changeDraftFood(event.target);
    if (event.target.name === "goalMode") {
      const manual = document.querySelector("#manual-goal-fields");
      const estimated = document.querySelector("#estimated-goal-fields");
      if (manual && estimated) {
        const useEstimate = event.target.value === "estimated";
        manual.hidden = useEstimate;
        estimated.hidden = !useEstimate;
        manual.querySelectorAll("input").forEach((input) => {
          input.disabled = useEstimate;
          input.required = !useEstimate;
        });
      }
    }
    if (event.target.name === "theme") {
      state.settings.theme = event.target.value;
      applyTheme();
    }
  });
  content.addEventListener("submit", (event) => {
    event.preventDefault();
    if (event.target.id === "analysis-form") handleAnalysis(event.target);
    else if (event.target.id === "profile-form") saveProfile(event.target);
    else if (event.target.id === "settings-form") handleSettingsSave(event.target);
  });

  window.addEventListener("hashchange", () => {
    registration.error = "";
    render();
    content.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) updateTimer();
  });

  window.addEventListener("storage", (event) => {
    if (event.key === "prato-em-dia-tracker-v1" && event.newValue) {
      showToast("Os dados foram atualizados em outra aba. Recarregue para sincronizar esta tela.");
    }
  });

  if (!window.location.hash) {
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/dashboard`);
  }
  render();
  if (loaded.error) state._storageWarningShown = true;
  window.setInterval(updateTimer, 1000);
})();
