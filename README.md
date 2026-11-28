# Componi mobile app · concept MVP (claude_mvp)

Open `index.html` in a browser. Nothing needs installing and there is no build step. You can also serve the folder locally:

```sh
python3 -m http.server 8766 --directory deliverables/drafts/claude_mvp
```

Then open `http://127.0.0.1:8766/`. On a desktop the app appears inside a phone frame; on a phone it fills the screen.

## What it shows

| Area | What you can try |
|---|---|
| **Home** | Machine connection card: Wi-Fi status, water level, boiler, fitted cassette and pods. Standby/wake, a simulated disconnect and reconnect, and low-water and low-syrup alerts. A **Brew again** button for your last drink. |
| **Instant drinks** | Eight preset drinks: Espresso, Lungo, Americano, Cappuccino, Latte, Flat White, Macchiato and Iced Latte. With **One-tap** on, a tap brews with default settings and gives 3 seconds to undo. The sliders icon (or One-tap off) opens a quick sheet for size, strength, pod and flavour shots. |
| **Brew** | Step-by-step progress (pod check, heating, syrup, extraction, milk) with a cup that fills as it brews. Afterwards it shows what was used and asks for tasting feedback. |
| **AI adjustment** | Feedback such as "too sweet" or "too strong" proposes one bounded change for the next cup. You see the before and after with constraint checks, then choose **Accept / Edit / Discard**. |
| **Create** | "Ask Componi" turns a text prompt into a recipe and flags flavours that aren't fitted. Each flavour has its own slider plus mL entry; limits are 20 mL per flavour and 30 mL total. There is a live cup preview, and you can save or brew the result. |
| **Recipes** | Three tabs: curated *For you*, *Saved* and *Discover*. *Discover* holds recipes that need a different cassette. Missing flavours block brewing. |
| **Supplies** | Cassette compartment levels and depletion ranges. A recommendation for the next cassette, including flavour likely to be left unused. Pod reorder, a subscription you can subscribe to, change the cadence of or cancel, and order history. |
| **Voice** | Microphone button using browser speech where available; otherwise type the command. Commands are always confirmed before anything happens. Examples: "Large caramel iced latte, strong", "That was too sweet", "Order two packs of pods". |

## Limits

- Everything is simulated: the machine connection, brewing, AI suggestions, voice interpretation, prices, orders and deliveries. The app makes no network requests. State is stored in the browser (`localStorage`); use **Reset demo** at the bottom of Supplies to start again.
- Prices, forecasts and pod names are illustrative. The AI rules are a placeholder for the backend described in `../componi-mvp-app/AI_USAGE_AND_FUNCTIONALITIES.md`. They do not show that the AI is feasible or that customers want it.
- Milk drinks assume the machine has a milk module. The project decisions do not establish that, so it needs confirming against the machine design (DEC-018).
