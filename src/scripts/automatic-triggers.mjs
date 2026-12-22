/* ============================================================
 * PF1e Automatic Triggers – Combat Lifecycle Automation
 *
 * Reads PF1 system boolean flags on items to automatically
 * perform actions when specific combat events occur.
 *
 * Boolean flags are set on the item sheet's Advanced tab.
 * Flag naming convention:  {trigger}_{action}
 *
 *   Triggers: onCombatStart, onCombatEnd, onTurnStart,
 *             onTurnEnd, onRoundStart
 *   Actions:  use, toggle, on, off, delete
 *
 * Examples:
 *   onCombatEnd_delete   – delete the item when combat ends
 *   onTurnStart_use      – use the item at the start of the
 *                           owner's turn
 *   onCombatStart_on     – activate the item when combat starts
 * ============================================================ */

const MODULE_ID = "pf1-automatic-triggers";
const DEBUG = false; // Set to false to silence diagnostic logs

/** Valid actions and what they do. */
const ACTIONS = ["use", "toggle", "on", "off", "delete"];

/** Trigger keys mapped to readable labels (for logging). */
const TRIGGERS = [
  "onCombatStart",
  "onCombatEnd",
  "onTurnStart",
  "onTurnEnd",
  "onRoundStart",
];

function log(...args) {
  if (DEBUG) console.error(`${MODULE_ID} |`, ...args);
}

function warn(...args) {
  console.error(`${MODULE_ID} |`, ...args);
}

Hooks.once("ready", () => {
  if (!game.user.isGM) {
    log("Not GM – skipping hook registration.");
    return;
  }

  /* ---- Helpers ---- */

  /**
   * Execute a trigger action on a single item.
   * @param {Item}   item
   * @param {string} action
   */
  async function executeTrigger(item, action) {
    log(`  Executing "${action}" on "${item.name}" (${item.id}) for actor "${item.actor?.name}"`);
    switch (action) {
      case "toggle":
        await item.setActive(!item.activeState);
        break;
      case "on":
        if (!item.activeState) await item.setActive(true);
        break;
      case "off":
        if (item.activeState) await item.setActive(false);
        break;
      case "use":
        // item.use() throws without an action.
        if (!item.defaultAction) {
          warn(`"${item.name}" on "${item.actor?.name}" has a use trigger but no action – skipped.`);
          return;
        }
        await item.use();
        break;
    }
  }

  /**
   * Process all items for a given trigger key across a set of actors.
   * Batches deletes per-actor for efficiency.
   * @param {Actor[]} actors
   * @param {string}  triggerKey - e.g. "onCombatEnd"
   */
  async function processTriggers(actors, triggerKey) {
    log(`Processing "${triggerKey}" for ${actors.length} actor(s):`, actors.map(a => a?.name));
    for (const actor of actors) {
      if (!actor) continue;
      const toDelete = [];

      for (const item of actor.items) {
        for (const action of ACTIONS) {
          const flagName = `${triggerKey}_${action}`;
          if (!item.hasItemBooleanFlag?.(flagName)) continue;

          log(`  Found flag "${flagName}" on item "${item.name}" (${item.id})`);
          if (action === "delete") {
            toDelete.push(item.id);
          } else {
            try {
              await executeTrigger(item, action);
            } catch (err) {
              warn(`"${flagName}" failed on "${item.name}" (${item.id}) of "${actor.name}":`, err);
            }
          }
          break;   // one action per trigger per item
        }
      }

      if (toDelete.length) {
        log(`  Batch deleting ${toDelete.length} item(s) from "${actor.name}":`, toDelete);
        try {
          await actor.deleteEmbeddedDocuments("Item", toDelete);
        } catch (err) {
          warn(`Deleting triggered items of "${actor.name}" failed:`, err);
        }
      }
    }
  }

  /** Only the active GM runs triggers, so a second GM never doubles them. */
  const isActiveGM = () => game.users.activeGM?.isSelf;

  /** Get all unique actors from a combat's combatants. */
  function getCombatActors(combat) {
    return [...new Set(
      combat.combatants.map(c => c.actor).filter(Boolean)
    )];
  }

  const actorOf = (combat, combatantId) =>
    combatantId ? combat.combatants.get(combatantId)?.actor ?? null : null;

  /** True when `a` is earlier in combat than `b`. */
  const isEarlier = (a, b) =>
    (a.round ?? 0) < (b.round ?? 0)
    || ((a.round ?? 0) === (b.round ?? 0) && (a.turn ?? 0) < (b.turn ?? 0));

  /**
   * Start, round start, turn end and turn start, in that order.
   * combatStart and combatRound fire only on the client that pressed the
   * button, so they are derived here instead: combatTurnChange fires on
   * every client after the update.
   */
  async function onTurnChange(combat, previous, current) {
    if (isEarlier(current, previous)) {
      log("  Combat stepped backward – nothing runs.");
      return;
    }

    const starting = !previous.round && current.round >= 1;
    if (starting) {
      await processTriggers(getCombatActors(combat), "onCombatStart");
    } else {
      const prevActor = actorOf(combat, previous.combatantId);
      if (prevActor) await processTriggers([prevActor], "onTurnEnd");
      if (current.round > previous.round) {
        await processTriggers(getCombatActors(combat), "onRoundStart");
      }
    }

    const curActor = actorOf(combat, current.combatantId);
    if (curActor) await processTriggers([curActor], "onTurnStart");
  }

  Hooks.on("combatTurnChange", (combat, previous, current) => {
    log("Hook: combatTurnChange – previous:", previous, "current:", current);
    if (!isActiveGM()) return;
    // The combat mutates both state objects on its next update.
    const prev = { ...previous };
    const cur = { ...current };
    onTurnChange(combat, prev, cur).catch(err => warn("Error processing a turn change:", err));
  });

  /* ---- Combat End ---- */
  // The deleted combat still holds its combatants. preDeleteCombat would fire
  // only on the deleting client.
  Hooks.on("deleteCombat", (combat) => {
    log("Hook: deleteCombat – started:", combat.started);
    if (!combat.started || !isActiveGM()) return;
    processTriggers(getCombatActors(combat), "onCombatEnd")
      .catch(err => warn(`Error processing "onCombatEnd":`, err));
  });

  console.log(`${MODULE_ID} | Automatic trigger hooks registered (debug=${DEBUG})`);
});
