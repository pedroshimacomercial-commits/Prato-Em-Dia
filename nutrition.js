(function (global) {
  "use strict";

  const foods = [
    { id: "rice", name: "Arroz branco cozido", aliases: ["arroz branco cozido", "arroz cozido", "arroz branco", "arroz"], kcal: 128, spread: 0.15, servingGrams: 160, cupGrams: 160 },
    { id: "brown-rice", name: "Arroz integral cozido", aliases: ["arroz integral cozido", "arroz integral"], kcal: 124, spread: 0.15, servingGrams: 160, cupGrams: 160 },
    { id: "beans", name: "Feijão cozido", aliases: ["feijao carioca cozido", "feijao preto cozido", "feijao carioca", "feijao preto", "feijao"], kcal: 77, spread: 0.15, servingGrams: 140, cupGrams: 170 },
    { id: "chicken-fried", name: "Frango frito ou empanado", aliases: ["frango empanado", "frango frito"], kcal: 240, spread: 0.22, servingGrams: 120 },
    { id: "chicken", name: "Frango grelhado ou assado", aliases: ["frango grelhado", "peito de frango", "frango assado", "frango"], kcal: 159, spread: 0.2, servingGrams: 120 },
    { id: "beef", name: "Carne bovina cozida", aliases: ["carne bovina", "carne moida", "carne de panela", "bife grelhado", "bife", "carne"], kcal: 220, spread: 0.2, servingGrams: 120 },
    { id: "fried-egg", name: "Ovo frito", aliases: ["ovos fritos", "ovo frito"], kcal: 196, spread: 0.25, servingGrams: 50, countUnit: true },
    { id: "scrambled-eggs", name: "Ovos mexidos", aliases: ["ovos mexidos", "ovo mexido"], kcal: 154, spread: 0.2, servingGrams: 50, countUnit: true },
    { id: "egg", name: "Ovo cozido", aliases: ["ovo cozido", "ovos cozidos", "ovos", "ovo"], kcal: 146, spread: 0.18, servingGrams: 50, countUnit: true },
    { id: "french-bread", name: "Pão francês", aliases: ["pao frances", "paozinho"], kcal: 300, spread: 0.15, servingGrams: 50, countUnit: true },
    { id: "whole-bread", name: "Pão integral", aliases: ["pao integral"], kcal: 253, spread: 0.15, servingGrams: 25, sliceGrams: 25 },
    { id: "margarine", name: "Margarina", aliases: ["margarina"], kcal: 596, spread: 0.2, servingGrams: 10, spoonGrams: 10 },
    { id: "whole-milk", name: "Leite integral", aliases: ["leite integral", "leite"], kcal: 61, spread: 0.15, servingGrams: 240, cupGrams: 240, density: 1.03 },
    { id: "yogurt", name: "Iogurte natural", aliases: ["iogurte natural", "iogurte"], kcal: 61, spread: 0.18, servingGrams: 170, cupGrams: 170 },
    { id: "pizza", name: "Pizza de calabresa", aliases: ["pizza de calabresa", "pizza calabresa", "pizza"], kcal: 270, spread: 0.22, servingGrams: 100, sliceGrams: 100 },
    { id: "banana", name: "Banana", aliases: ["banana prata", "banana nanica", "banana"], kcal: 98, spread: 0.15, servingGrams: 90, countUnit: true },
    { id: "apple", name: "Maçã", aliases: ["maca"], kcal: 56, spread: 0.15, servingGrams: 130, countUnit: true },
    { id: "oats", name: "Aveia", aliases: ["aveia em flocos", "aveia"], kcal: 394, spread: 0.15, servingGrams: 30, spoonGrams: 10, cupGrams: 80 },
    { id: "pasta", name: "Macarrão cozido", aliases: ["macarrao cozido", "macarrao"], kcal: 157, spread: 0.18, servingGrams: 150, cupGrams: 140 },
    { id: "potato", name: "Batata cozida", aliases: ["batata inglesa cozida", "batata cozida", "batata"], kcal: 52, spread: 0.15, servingGrams: 130, countUnit: true },
    { id: "sweet-potato", name: "Batata-doce cozida", aliases: ["batata doce cozida", "batata doce"], kcal: 77, spread: 0.15, servingGrams: 130, countUnit: true },
    { id: "salad", name: "Salada de folhas", aliases: ["salada de folhas", "salada verde", "salada"], kcal: 20, spread: 0.3, servingGrams: 80, cupGrams: 35 },
    { id: "tomato", name: "Tomate", aliases: ["tomate"], kcal: 18, spread: 0.15, servingGrams: 60, countUnit: true },
    { id: "minas-cheese", name: "Queijo minas", aliases: ["queijo minas frescal", "queijo minas", "queijo"], kcal: 264, spread: 0.18, servingGrams: 30, sliceGrams: 30 },
    { id: "fried-fish", name: "Peixe frito", aliases: ["peixe empanado", "peixe frito"], kcal: 220, spread: 0.22, servingGrams: 120 },
    { id: "fish", name: "Peixe grelhado ou assado", aliases: ["peixe grelhado", "file de peixe", "peixe assado", "peixe"], kcal: 140, spread: 0.2, servingGrams: 120 },
    { id: "orange", name: "Laranja", aliases: ["laranja"], kcal: 47, spread: 0.15, servingGrams: 130, countUnit: true },
    { id: "lentils", name: "Lentilha cozida", aliases: ["lentilha cozida", "lentilha"], kcal: 93, spread: 0.15, servingGrams: 140, cupGrams: 190 },
    { id: "chickpeas", name: "Grão-de-bico cozido", aliases: ["grao de bico cozido", "grao de bico"], kcal: 164, spread: 0.15, servingGrams: 140, cupGrams: 165 },
    { id: "tofu", name: "Tofu", aliases: ["tofu"], kcal: 76, spread: 0.2, servingGrams: 100 },
    { id: "tapioca", name: "Tapioca preparada", aliases: ["tapioca"], kcal: 230, spread: 0.2, servingGrams: 60, spoonGrams: 20 },
    { id: "avocado", name: "Abacate", aliases: ["abacate"], kcal: 96, spread: 0.18, servingGrams: 100, cupGrams: 150 },
    { id: "peanuts", name: "Amendoim ou castanhas", aliases: ["castanhas", "amendoim"], kcal: 580, spread: 0.18, servingGrams: 20, handfulGrams: 25, spoonGrams: 10 },
    { id: "orange-juice", name: "Suco de laranja", aliases: ["suco de laranja", "suco natural"], kcal: 45, spread: 0.2, servingGrams: 240, cupGrams: 240, density: 1 }
  ];

  const foodsById = new Map(foods.map((food) => [food.id, food]));

  function normalize(value) {
    return String(value || "")
      .toLocaleLowerCase("pt-BR")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function gramsFromQuantity(amount, unit, food) {
    if (!Number.isFinite(amount) || amount <= 0) return null;
    if (unit === "kg") return amount * 1000;
    if (unit === "g" || unit === "grama" || unit === "gramas") return amount;
    if (unit === "oz" || unit === "onca" || unit === "oncas") return amount * 28.3495;
    if (unit === "ml" || unit === "l") return amount * (unit === "l" ? 1000 : 1) * (food.density || 1);
    if (["fatia", "fatias"].includes(unit)) return amount * (food.sliceGrams || food.servingGrams || 0) || null;
    if (["copo", "copos", "xicara", "xicaras"].includes(unit)) return amount * (food.cupGrams || food.servingGrams || 0) || null;
    if (["colher", "colheres"].includes(unit)) return amount * (food.spoonGrams || food.servingGrams || 0) || null;
    if (["punhado", "punhados"].includes(unit)) return amount * (food.handfulGrams || food.servingGrams || 0) || null;
    if (["un", "unidade", "unidades"].includes(unit) || (!unit && food.countUnit)) {
      return amount * (food.servingGrams || 0) || null;
    }
    return null;
  }

  function quantityFromPrefix(prefix, food) {
    const match = prefix.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*(kg|gramas?|g|ml|l|oz|oncas?|unidades?|un|fatias?|pedacos?|copos?|xicaras?|colheres?|punhados?)?\s*(?:de|do|da)?\s*$/);
    if (!match) return null;
    const amount = Number(match[1].replace(",", "."));
    let unit = match[2] || "";
    if (unit === "grama") unit = "grama";
    if (unit === "gramas") unit = "gramas";
    if (unit === "pedaco" || unit === "pedacos") unit = "fatia";
    const grams = gramsFromQuantity(amount, unit, food);
    return grams ? { grams: Math.round(grams), enteredAmount: amount, enteredUnit: unit || (food.countUnit ? "unidades" : "g") } : null;
  }

  function findFood(segment) {
    const aliases = foods.flatMap((food) => food.aliases.map((alias) => ({ food, alias: normalize(alias) })))
      .sort((left, right) => right.alias.length - left.alias.length);
    for (const candidate of aliases) {
      const index = segment.indexOf(candidate.alias);
      if (index < 0) continue;
      const before = segment[index - 1] || "";
      const after = segment[index + candidate.alias.length] || "";
      if (/[a-z0-9]/.test(before) || /[a-z0-9]/.test(after)) continue;
      return { food: candidate.food, index };
    }
    return null;
  }

  function parseMealDescription(description) {
    const prepared = normalize(description)
      .replace(/\buma\b|\bum\b/g, "1")
      .replace(/\bdois\b|\bduas\b/g, "2")
      .replace(/\btres\b/g, "3")
      .replace(/\bquatro\b/g, "4")
      .replace(/^(?:eu\s+)?(?:comi|almocei|jantei|tomei|bebi|consumi)\s+/g, "");
    const segments = prepared.split(/[,;\n]|\s+\be\b\s+|\s+\bcom\b\s+/).map((part) => part.trim()).filter(Boolean);
    const items = segments.map((segment) => {
      const found = findFood(segment);
      if (!found) {
        return { foodId: null, name: segment, grams: null, kcalMin: null, kcalMax: null, manual: true };
      }

      const quantity = quantityFromPrefix(segment.slice(0, found.index), found.food);
      return {
        foodId: found.food.id,
        name: found.food.name,
        grams: quantity ? quantity.grams : null,
        enteredAmount: quantity ? quantity.enteredAmount : null,
        enteredUnit: quantity ? quantity.enteredUnit : "",
        kcalMin: null,
        kcalMax: null,
        manual: false
      };
    });

    return items.length ? items : [{ foodId: null, name: String(description).trim(), grams: null, kcalMin: null, kcalMax: null, manual: true }];
  }

  function rangeForItem(item) {
    if (!Number.isFinite(Number(item.grams)) || Number(item.grams) <= 0) return null;
    if (item.manual || !item.foodId) {
      const low = Number(item.kcalMin);
      const high = Number(item.kcalMax);
      if (!Number.isFinite(low) || !Number.isFinite(high) || low < 0 || high < low) return null;
      return { min: Math.round(low), max: Math.round(high) };
    }

    const food = foodsById.get(item.foodId);
    if (!food) return null;
    const estimate = food.kcal * Number(item.grams) / 100;
    return {
      min: Math.max(0, Math.round(estimate * (1 - food.spread))),
      max: Math.round(estimate * (1 + food.spread))
    };
  }

  function roundDown(value, step) {
    return Math.floor(value / step) * step;
  }

  function roundUp(value, step) {
    return Math.ceil(value / step) * step;
  }

  function estimateTarget(profile) {
    const age = Number(profile.age);
    const weight = Number(profile.weightKg);
    const height = Number(profile.heightCm);
    const activity = Number(profile.activity);
    if (!Number.isFinite(age) || age < 18 || age > 100) {
      return { error: "Para uma estimativa automática, a idade precisa estar entre 18 e 100 anos. Procure orientação profissional para menores de idade." };
    }
    if (profile.pregnant || profile.lactating || String(profile.healthConditions || "").trim()) {
      return { error: "Com gestação, amamentação ou condições de saúde informadas, a meta automática não é apropriada. Defina-a com um profissional de saúde." };
    }
    if (!Number.isFinite(weight) || weight < 35 || weight > 300 || !Number.isFinite(height) || height < 130 || height > 230) {
      return { error: "Confira peso (35–300 kg) e altura (130–230 cm) para calcular uma estimativa." };
    }
    if (!Number.isFinite(activity) || !["female", "male"].includes(profile.sex)) {
      return { error: "Informe o sexo biológico usado pela fórmula e o nível de atividade; ou escolha uma meta manual." };
    }

    const adjustment = profile.sex === "female" ? -161 : 5;
    const bmr = 10 * weight + 6.25 * height - 5 * age + adjustment;
    const tdee = bmr * activity;
    let min;
    let max;
    if (profile.objective === "loss") {
      min = tdee - 500;
      max = tdee - 250;
    } else if (profile.objective === "gain" || profile.objective === "muscle") {
      min = tdee + 100;
      max = tdee + 300;
    } else {
      min = tdee - 100;
      max = tdee + 100;
    }
    if (min < 1200 || max > 5000) {
      return { error: "A faixa estimada ficou fora de 1.200–5.000 kcal/dia. Não vamos sugerir uma meta extrema; procure um profissional para orientação individual." };
    }

    return {
      bmr: Math.round(bmr),
      tdee: Math.round(tdee),
      min: roundDown(min, 50),
      max: roundUp(max, 50)
    };
  }

  global.PratoNutrition = {
    foods,
    normalize,
    parseMealDescription,
    rangeForItem,
    estimateTarget
  };
})(window);
