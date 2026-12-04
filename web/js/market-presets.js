// Marketplace configurations supplied with PlayGloss 0.2.4.
var PGMarketPresets = [
  {
    "name": "Challenging",
    "description": "Hard answer times and three hearts in Infinite mode.",
    "config": {
      "app": "PlayGloss",
      "kind": "custom-mode",
      "version": 1,
      "custom": {
        "extreme": false,
        "inf": true,
        "hearts": 3,
        "targetScore": 100,
        "time": "hard",
        "levelColors": {},
        "nameFilters": [],
        "nameFilterOptions": {
          "ignoreCase": false,
          "symbolSwaps": false,
          "ignoreSeparators": false,
          "ignoreRepeatedLetters": false,
          "ignoreLatinAccents": false
        }
      }
    }
  },
  {
    "name": "Impossible",
    "description": "Extreme wheel odds, the shortest answer times, and one heart.",
    "config": {
      "app": "PlayGloss",
      "kind": "custom-mode",
      "version": 1,
      "custom": {
        "extreme": true,
        "inf": true,
        "hearts": 1,
        "targetScore": 100,
        "time": "impossible",
        "levelColors": {},
        "nameFilters": [],
        "nameFilterOptions": {
          "ignoreCase": false,
          "symbolSwaps": false,
          "ignoreSeparators": false,
          "ignoreRepeatedLetters": false,
          "ignoreLatinAccents": false
        }
      }
    }
  },
  {
    "name": "Easiest",
    "description": "The wheel only awards the two easiest levels, 3x, or Free 5 before the surprise slice is considered.",
    "config": {
      "app": "PlayGloss",
      "kind": "advanced-custom-mode",
      "version": 1,
      "custom": {
        "extreme": false,
        "inf": false,
        "hearts": 1,
        "targetScore": 100,
        "time": "very-easy",
        "levelColors": {},
        "nameFilters": [],
        "nameFilterOptions": {
          "ignoreCase": false,
          "symbolSwaps": false,
          "ignoreSeparators": false,
          "ignoreRepeatedLetters": false,
          "ignoreLatinAccents": false
        }
      },
      "advanced": {
        "weights": {
          "very-easy": 25,
          "easy": 25,
          "normal": 0,
          "hard": 0,
          "very-hard": 0,
          "extremely-hard": 0,
          "insanely-hard": 0,
          "impossible": 0,
          "x2": 0,
          "x3": 25,
          "shield": 0,
          "free": 25
        },
        "eggEnabled": true,
        "questionsMode": "default",
        "customQuestions": [],
        "eggMultiplier": 1000
      }
    }
  },
  {
    "name": "Extremely Challenging",
    "description": "Extreme wheel odds, Very Hard answer times, and a 300-point target.",
    "config": {
      "app": "PlayGloss",
      "kind": "advanced-custom-mode",
      "version": 1,
      "custom": {
        "extreme": true,
        "inf": false,
        "hearts": 3,
        "targetScore": 300,
        "time": "very-hard",
        "levelColors": {},
        "nameFilters": [],
        "nameFilterOptions": {
          "ignoreCase": false,
          "symbolSwaps": false,
          "ignoreSeparators": false,
          "ignoreRepeatedLetters": false,
          "ignoreLatinAccents": false
        }
      },
      "advanced": {
        "weights": {
          "very-easy": 34.08,
          "easy": 20.44,
          "normal": 13.63,
          "hard": 10.22,
          "very-hard": 6.81,
          "extremely-hard": 5.11,
          "insanely-hard": 3.41,
          "impossible": 1.7,
          "x2": 1.02,
          "x3": 0.68,
          "shield": 2.56,
          "free": 0.34
        },
        "eggEnabled": true,
        "questionsMode": "default",
        "customQuestions": [],
        "eggMultiplier": 1
      }
    }
  }
];

var PGMarketSettings = [
  {
    "name": "Extreme",
    "description": "Dark red theme, Extreme wheel odds and Advanced Mode.",
    "config": {
      "app": "PlayGloss",
      "kind": "settings",
      "version": 1,
      "settings": {
        "theme": "dark",
        "scheme": "extreme",
        "accent": "#1565c0",
        "font-family": "system",
        "font-size": "1",
        "bg-type": "scheme",
        "bg-color": "#000000",
        "bg-fit": "cover",
        "bg-blur": "0",
        "mode": "extreme",
        "infinite": "0",
        "mode-theme-owned": "0",
        "advanced-mode": "1",
        "docs-side": "left",
        "playgloss-audio-volume": "100",
        "playgloss-power-ups": "{\"extra\":[],\"shield\":50,\"free\":5,\"colors\":{}}"
      },
      "artwork": {}
    }
  },
  {
    "name": "Average Linux",
    "description": "Dark green background, lime accent and JetBrains Mono.",
    "config": {
      "app": "PlayGloss",
      "kind": "settings",
      "version": 1,
      "settings": {
        "theme": "dark",
        "scheme": "custom",
        "accent": "#84cc16",
        "font-family": "jetbrains-mono",
        "font-size": "0.9",
        "bg-type": "color",
        "bg-color": "#1f3f2b",
        "bg-fit": "cover",
        "bg-blur": "0",
        "advanced-mode": "1",
        "docs-side": "right",
        "playgloss-audio-volume": "100"
      },
      "artwork": {}
    }
  },
  {
    "name": "Catpuccin (Mocha)",
    "description": "Mocha background, light accent and JetBrains Mono.",
    "config": {
      "app": "PlayGloss",
      "kind": "settings",
      "version": 1,
      "settings": {
        "theme": "dark",
        "scheme": "custom",
        "accent": "#cdd6f4",
        "font-family": "jetbrains-mono",
        "font-size": "0.9",
        "bg-type": "color",
        "bg-color": "#1e1e2e",
        "bg-fit": "cover",
        "bg-blur": "0",
        "advanced-mode": "1",
        "docs-side": "right",
        "playgloss-audio-volume": "100"
      },
      "artwork": {}
    }
  },
  {
    "name": "Average Windows",
    "description": "Light theme, cyan accent and Segoe UI.",
    "config": {
      "app": "PlayGloss",
      "kind": "settings",
      "version": 1,
      "settings": {
        "theme": "light",
        "scheme": "custom",
        "accent": "#17c3d4",
        "font-family": "segoe",
        "font-size": "1",
        "bg-type": "scheme",
        "bg-color": "#000000",
        "bg-fit": "cover",
        "bg-blur": "0",
        "playgloss-audio-volume": "100"
      },
      "artwork": {}
    }
  }
];
