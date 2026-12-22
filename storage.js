(function (global) {
  "use strict";

  const STATE_KEY = "prato-em-dia-tracker-v1";
  const LEGACY_GOAL_KEY = "prato-em-dia-goal";
  const categoryMigrations = {
    breakfast: "breakfast",
    morningSnack: "snack",
    lunch: "lunch",
    afternoonSnack: "snack",
    snack: "snack",
    dinner: "dinner",
    supper: "dinner",
    other: "snack"
  };

  function migrateCategory(category) {
    return Object.prototype.hasOwnProperty.call(categoryMigrations, category)
      ? categoryMigrations[category]
      : category;
  }

  function mergeMealSettings(saved, defaults) {
    const settings = saved || {};
    return {
      breakfast: settings.breakfast || defaults.breakfast,
      lunch: settings.lunch || defaults.lunch,
      snack: settings.snack || settings.afternoonSnack || settings.morningSnack || settings.other || defaults.snack,
      dinner: settings.dinner || settings.supper || defaults.dinner
    };
  }

  function defaultSettings() {
    return {
      remindersEnabled: true,
      notificationsEnabled: false,
      theme: "system",
      unit: "metric",
      schedule: {
        breakfast: "08:00",
        lunch: "13:00",
        snack: "16:00",
        dinner: "19:00"
      },
      intervals: {
        breakfast: 3,
        lunch: 3,
        snack: 3,
        dinner: 3
      }
    };
  }

  function makeDefaultState() {
    return {
      version: 2,
      profile: null,
      days: {},
      settings: defaultSettings(),
      timer: null
    };
  }

  function mergeState(stored) {
    const state = makeDefaultState();
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return state;
    state.profile = stored.profile && typeof stored.profile === "object" ? stored.profile : null;
    state.days = stored.days && typeof stored.days === "object" && !Array.isArray(stored.days) ? stored.days : {};
    Object.keys(state.days).forEach((date) => {
      const day = state.days[date];
      if (day && Array.isArray(day.meals)) {
        day.meals = day.meals.map((meal) => meal && typeof meal === "object"
          ? { ...meal, category: migrateCategory(meal.category) }
          : meal);
      }
    });
    state.timer = stored.timer && typeof stored.timer === "object" ? stored.timer : null;
    if (state.timer) {
      state.timer.category = migrateCategory(state.timer.category);
      state.timer.sourceCategory = migrateCategory(state.timer.sourceCategory);
    }
    if (stored.settings && typeof stored.settings === "object") {
      state.settings = {
        ...state.settings,
        ...stored.settings,
        schedule: mergeMealSettings(stored.settings.schedule, state.settings.schedule),
        intervals: mergeMealSettings(stored.settings.intervals, state.settings.intervals)
      };
    }
    return state;
  }

  function load() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (raw) {
        try {
          return { state: mergeState(JSON.parse(raw)), legacyGoal: null, error: null };
        } catch (error) {
          return { state: makeDefaultState(), legacyGoal: null, error: "Os dados salvos estavam corrompidos. Começamos um perfil novo sem apagar o arquivo original." };
        }
      }
      let legacyGoal = null;
      try {
        const value = Number(localStorage.getItem(LEGACY_GOAL_KEY));
        if (Number.isFinite(value) && value >= 500 && value <= 10000) legacyGoal = value;
      } catch (error) {
        return { state: makeDefaultState(), legacyGoal: null, error: "O navegador bloqueou a leitura dos dados locais." };
      }
      return { state: makeDefaultState(), legacyGoal, error: null };
    } catch (error) {
      return { state: makeDefaultState(), legacyGoal: null, error: "O navegador bloqueou o armazenamento local. Os dados não poderão ser mantidos após fechar o aplicativo." };
    }
  }

  function save(state) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
      return { ok: true, error: null };
    } catch (error) {
      return { ok: false, error: "Não foi possível salvar neste navegador. As alterações permanecem disponíveis nesta sessão, mas podem não ser mantidas." };
    }
  }

  global.PratoStorage = { load, save, defaultSettings };
})(window);
