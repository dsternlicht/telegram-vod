// Look and language: picks the theme (themes/<name>/ or a folder path) and the locale (locales/<code>.json),
// and merges their text into one set of strings for the web app.
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const THEMES_DIR = path.join(ROOT, "themes");
const LOCALES_DIR = path.join(ROOT, "locales");

function readJSON(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw new Error(`Couldn't read ${path.relative(ROOT, file)}: ${e.message}`);
  }
}

function builtInThemes() {
  try {
    return fs.readdirSync(THEMES_DIR).filter((d) => fs.existsSync(path.join(THEMES_DIR, d, "theme.json")));
  } catch {
    return [];
  }
}

// "kids" → themes/kids. Anything that looks like a path ("./my-themes/x", "/abs/x") is used as is.
function themeDir(name) {
  const isPath = name.includes("/") || name.includes("\\") || name.startsWith(".");
  const dir = isPath ? path.resolve(ROOT, name) : path.join(THEMES_DIR, name);
  if (!fs.existsSync(path.join(dir, "theme.json"))) {
    throw new Error(`Theme "${name}" not found (no theme.json in ${dir}). Built-in themes: ${builtInThemes().join(", ")}`);
  }
  return dir;
}

// A theme can build on another with "extends": "kids". Returns the chain, base theme first.
function themeChain(name, seen = []) {
  const dir = themeDir(name);
  if (seen.includes(dir)) throw new Error(`Theme "${name}" extends itself`);
  const json = readJSON(path.join(dir, "theme.json"));
  const parent = json.extends ? themeChain(json.extends, [...seen, dir]) : [];
  return [...parent, { dir, json }];
}

function loadConfig(env = process.env) {
  const themeName = (env.THEME || "cinema").trim();
  const chain = themeChain(themeName);
  const dir = chain[chain.length - 1].dir;
  // Later themes in the chain win; their strings merge per language.
  const theme = {};
  const themeStrings = {};
  for (const { json } of chain) {
    Object.assign(theme, json);
    for (const [lang, values] of Object.entries(json.strings || {})) themeStrings[lang] = { ...themeStrings[lang], ...values };
  }

  const locale = (env.LOCALE || theme.locale || "en").trim();
  const base = readJSON(path.join(LOCALES_DIR, "en.json"));
  const chosen = readJSON(path.join(LOCALES_DIR, `${locale}.json`));
  if (!chosen) {
    const all = fs.readdirSync(LOCALES_DIR).map((f) => f.replace(/\.json$/, ""));
    throw new Error(`Locale "${locale}" not found. Available: ${all.join(", ")} (add locales/${locale}.json for a new one)`);
  }
  // Missing keys fall back to English; a theme can add or replace text per language.
  const strings = { ...base, ...chosen, ...themeStrings["*"], ...themeStrings[locale] };
  const title = (env.APP_TITLE || "").trim() || strings.appTitle;

  // The nearest theme in the chain that has the file.
  const lastWith = (f) => {
    const hit = [...chain].reverse().find((t) => fs.existsSync(path.join(t.dir, f)));
    return hit ? path.join(hit.dir, f) : null;
  };
  return {
    themeName,
    themeDirs: chain.map((t) => t.dir).reverse(), // own folder first, then the ones it extends
    themeDir: dir,
    theme: {
      name: theme.name || themeName,
      logo: theme.logo ?? "▶",
      fonts: theme.fonts || null, // Google Fonts stylesheet URL
      color: theme.color || "#0b0b0f", // browser / home screen color
      // Every theme.css in the chain, base first, so a theme only has to restyle what it changes.
      css: chain.map((t) => path.join(t.dir, "theme.css")).filter((f) => fs.existsSync(f)),
      loader: lastWith("loader.html"), // the animation above the title while a video starts
      loaderBackground: lastWith("loader-bg.html"), // full-screen layer behind it
      icons: lastWith("icons"),
    },
    locale,
    lang: strings.lang || locale,
    dir: strings.dir === "rtl" ? "rtl" : "ltr",
    title,
    strings,
    // "auto": group videos into seasons when their names say so. "off": one flat list.
    seasons: (env.SEASONS || "auto").trim().toLowerCase() !== "off",
    episodePattern: (env.EPISODE_PATTERN || "").trim() || null,
  };
}

module.exports = { loadConfig };
