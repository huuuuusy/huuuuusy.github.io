(function () {
  "use strict";

  var publicationGroups = [
    {
      name: "lead",
      startSelector: "#lead-author-publications",
      stopSelector: "#collaborative-publications",
      visiblePaperCount: 5,
      collapsedLabel: "Show all lead or corresponding-author publications",
      expandedLabel: "Show selected lead or corresponding-author publications"
    },
    {
      name: "collaborative",
      startSelector: "#collaborative-publications",
      stopSelector: "#preprints",
      visiblePaperCount: 5,
      collapsedLabel: "Show all collaborative publications",
      expandedLabel: "Show selected collaborative publications"
    },
    {
      name: "preprints",
      startSelector: "#preprints",
      stopSelector: null,
      visiblePaperCount: 3,
      collapsedLabel: "Show all preprints",
      expandedLabel: "Show selected preprints"
    }
  ];

  function collectAdditionalItems(section, config, browser) {
    var start = section.querySelector(config.startSelector);
    var stop = config.stopSelector
      ? section.querySelector(config.stopSelector)
      : browser;

    if (!start || !stop) {
      return [];
    }

    var paperCount = 0;
    var hideFollowingItems = false;
    var additionalItems = [];
    var element = start.nextElementSibling;

    while (element && element !== stop && element !== browser) {
      if (element.classList.contains("paper-box")) {
        paperCount += 1;
        hideFollowingItems = paperCount > config.visiblePaperCount;
      }

      if (hideFollowingItems) {
        element.classList.add(
          "publication-item--additional",
          "publication-item--" + config.name
        );
        element.hidden = true;
        additionalItems.push(element);
      }

      element = element.nextElementSibling;
    }

    return additionalItems;
  }

  function initialisePublicationGroup(section, config) {
    var browser = section.querySelector(
      '.publication-browser[data-publication-group="' + config.name + '"]'
    );
    var toggle = section.querySelector(
      '.publication-toggle[data-publication-toggle="' + config.name + '"]'
    );

    if (!browser || !toggle) {
      return;
    }

    var additionalItems = collectAdditionalItems(section, config, browser);

    if (!additionalItems.length) {
      return;
    }

    browser.classList.add("is-ready");
    toggle.hidden = false;

    function updateLabel(expanded) {
      var label = toggle.querySelector(".publication-toggle__label");
      label.textContent = expanded
        ? config.expandedLabel
        : config.collapsedLabel;
    }

    function setExpanded(expanded) {
      var icon = toggle.querySelector(".publication-toggle__icon");

      additionalItems.forEach(function (item) {
        item.hidden = !expanded;
      });

      toggle.setAttribute("aria-expanded", String(expanded));
      updateLabel(expanded);
      icon.textContent = expanded ? "↑" : "↓";
      notifyChange(section);
    }

    function revealHashTarget(hash) {
      if (!hash || hash.charAt(0) !== "#") {
        return;
      }

      var target = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (!target) {
        return;
      }

      var additionalItem = target.closest(
        ".publication-item--additional.publication-item--" + config.name
      );
      if (!additionalItem) {
        return;
      }

      setExpanded(true);
      window.requestAnimationFrame(function () {
        additionalItem.scrollIntoView({ block: "start" });
      });
    }

    setExpanded(false);

    toggle.addEventListener("click", function () {
      setExpanded(toggle.getAttribute("aria-expanded") !== "true");
    });

    window.addEventListener("hashchange", function () {
      revealHashTarget(window.location.hash);
    });

    document.addEventListener("click", function (event) {
      var link = event.target.closest('a[href^="#"]');
      if (!link) {
        return;
      }

      window.setTimeout(function () {
        revealHashTarget(link.getAttribute("href"));
      }, 0);
    });

    revealHashTarget(window.location.hash);
  }

  // Line filter: a paper belongs to the research lines whose framework card
  // lists it as a chip, so the chips stay the single source of the mapping.
  var LINE_KEYS = ["conditions", "time", "humans"];
  var ANCHOR_ALIASES = {
    "ECCV26-Temporal": "DASTrack",
    "SOEI-AAAIW": "EduEval",
    "EduVerse-AAAIW": "EduVerse",
    "EduPersona-AAAIW": "EduPersona"
  };

  function readLineMap() {
    var map = {};
    var cards = document.querySelectorAll(".research-framework .crossing");

    Array.prototype.forEach.call(cards, function (card, index) {
      var key = LINE_KEYS[index];
      var chips = card.querySelectorAll('.paper-chip[href^="#"]');

      Array.prototype.forEach.call(chips, function (chip) {
        var id = chip.getAttribute("href").slice(1);
        (map[id] = map[id] || []).push(key);
      });
    });

    return map;
  }

  function entryLines(entry, lineMap) {
    var lines = [];
    var anchors = entry.querySelectorAll(".anchor[id]");

    Array.prototype.forEach.call(anchors, function (anchor) {
      var id = ANCHOR_ALIASES[anchor.id] || anchor.id;
      (lineMap[id] || []).forEach(function (key) {
        if (lines.indexOf(key) === -1) {
          lines.push(key);
        }
      });
    });

    return lines;
  }

  function isCollapsed(entry, section) {
    if (!entry.classList.contains("publication-item--additional")) {
      return false;
    }

    var group = publicationGroups.filter(function (config) {
      return entry.classList.contains("publication-item--" + config.name);
    })[0];
    var toggle = group && section.querySelector(
      '.publication-toggle[data-publication-toggle="' + group.name + '"]'
    );

    return !toggle || toggle.getAttribute("aria-expanded") !== "true";
  }

  function initialiseLineFilter(section) {
    var filter = section.querySelector(".publication-filter");
    var lineMap = readLineMap();

    if (!filter || !Object.keys(lineMap).length) {
      return;
    }

    var entries = Array.prototype.map.call(
      section.querySelectorAll(".paper-box, .workshop-list li"),
      function (element) {
        return { element: element, lines: entryLines(element, lineMap) };
      }
    );
    var headings = Array.prototype.slice.call(section.querySelectorAll("h2, h3"));
    var browsers = section.querySelectorAll(".publication-browser");
    var options = filter.querySelectorAll(".publication-filter__option");

    function headingHasVisibleEntry(heading, index) {
      var level = heading.tagName;
      var next = headings.slice(index + 1).filter(function (other) {
        return level === "H3" || other.tagName === "H2";
      })[0];

      return entries.some(function (entry) {
        var element = entry.element;
        var after = heading.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING;
        var before = !next || (next.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_PRECEDING);
        return after && before && !element.hidden;
      });
    }

    function apply(line) {
      // Containers and headings inside a collapsed group (for example the
      // workshop list) open while a line is selected; empty headings are
      // hidden again below.
      Array.prototype.forEach.call(
        section.querySelectorAll(".publication-item--additional"),
        function (element) {
          element.hidden = line === "all" ? isCollapsed(element, section) : false;
        }
      );

      entries.forEach(function (entry) {
        entry.element.hidden = line === "all"
          ? isCollapsed(entry.element, section)
          : entry.lines.indexOf(line) === -1;
      });

      Array.prototype.forEach.call(browsers, function (browser) {
        browser.hidden = line !== "all";
      });

      headings.forEach(function (heading, index) {
        heading.hidden = line === "all"
          ? isCollapsed(heading, section)
          : !headingHasVisibleEntry(heading, index);
      });

      Array.prototype.forEach.call(options, function (option) {
        option.setAttribute("aria-pressed", String(option.getAttribute("data-line") === line));
      });

      notifyChange(section);
    }

    filter.addEventListener("click", function (event) {
      var option = event.target.closest(".publication-filter__option");

      if (option) {
        apply(option.getAttribute("data-line"));
      }
    });

    filter.hidden = false;
  }

  // Rail colour at position t within a year (0 = newest, 1 = oldest):
  // NTU blue fading to a pale blue.
  function railColour(t) {
    var from = [24, 28, 98];
    var to = [214, 219, 240];
    var mix = from.map(function (value, index) {
      return Math.round(value + (to[index] - value) * Math.min(1, Math.max(0, t)));
    });
    return "rgb(" + mix.join(", ") + ")";
  }

  // Give each year's bar the same fade, from NTU blue at the year's newest
  // shown item to a pale blue at its oldest; each item gets its slice of it.
  function paintRail(items) {
    var groups = {};

    items.forEach(function (item) {
      var year = item.getAttribute("data-year");
      (groups[year] = groups[year] || []).push(item);
    });

    Object.keys(groups).forEach(function (year) {
      // Split the fade by each item's height so it runs evenly down the bar.
      var group = groups[year];
      var heights = group.map(function (item) {
        return Math.max(1, item.offsetHeight);
      });
      var total = heights.reduce(function (sum, height) {
        return sum + height;
      }, 0);
      var offset = 0;

      group.forEach(function (item, index) {
        item.style.setProperty("--rail-top", railColour(offset / total));
        offset += heights[index];
        item.style.setProperty("--rail-bottom", railColour(offset / total));
      });
    });
  }


  function notifyChange(section) {
    section.dispatchEvent(new CustomEvent("publications:change"));
  }

  // Year timeline for collaborative work: the list runs newest first, so the
  // first visible paper of each year carries the year label in the left rail.
  function initialiseYearTimeline(section) {
    var start = section.querySelector("#collaborative-publications");

    if (!start) {
      return;
    }

    var papers = [];
    var element = start.nextElementSibling;

    while (element && !element.matches("h2, h3")) {
      if (element.classList.contains("paper-box")) {
        var badge = element.querySelector(".badge");
        var year = badge && badge.textContent.match(/(19|20)\d{2}/);

        if (year) {
          element.setAttribute("data-year", year[0]);
          element.classList.add("paper-box--timeline");
          papers.push(element);
        }
      }

      element = element.nextElementSibling;
    }

    if (!papers.length) {
      return;
    }


    function update() {
      var previousYear = null;

      papers.forEach(function (paper) {
        var isStart = !paper.hidden && paper.getAttribute("data-year") !== previousYear;

        paper.classList.toggle("paper-box--year-start", isStart);
        paper.classList.toggle("paper-box--timeline-first", isStart && previousYear === null);
        if (!paper.hidden) {
          previousYear = paper.getAttribute("data-year");
        }
      });

      // Each shown year gets the full fade, whatever is collapsed or filtered.
      paintRail(papers.filter(function (paper) {
        return !paper.hidden;
      }));
    }

    section.classList.add("has-year-timeline");
    section.addEventListener("publications:change", update);
    update();
  }

  function initialisePublicationBrowser() {
    var section = document.querySelector(".home-section--publications");

    if (!section) {
      return;
    }

    initialiseYearTimeline(section);

    publicationGroups.forEach(function (config) {
      initialisePublicationGroup(section, config);
    });

    initialiseLineFilter(section);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialisePublicationBrowser);
  } else {
    initialisePublicationBrowser();
  }
})();
