(function (root) {
  "use strict";
  const I = () => root.Isoline;
  const S = () => root.Studio;
  const text = (v) => (typeof v === "string" ? v : JSON.stringify(v, null, 2));
  const ok = (v) => (v && Array.isArray(v.content) ? v : { content: [{ type: "text", text: text(v) }] });
  const jpeg = (canvas, q = 0.82) => canvas.toDataURL("image/jpeg", q).split(",")[1];
  const image = (canvas) => ({ type: "image", data: jpeg(canvas), mimeType: "image/jpeg" });
  let options = [];
  const fail = (e) => ({ content: [{ type: "text", text: "Error: " + (e?.message || e) }], isError: true });
  const ROUTES = ["home", "studio", "palettes", "components"];
  const go = async (r) => { if (root.Shell?.route !== r) { root.Shell.go(r); await new Promise((res) => setTimeout(res, 450)); } };
  const hexList = { type: "array", items: { type: "string", pattern: "^#?[0-9a-fA-F]{6}$" }, minItems: 2, maxItems: 8, description: "Hex colors such as #1c1c1e" };
  const save = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const presetNames = () => { try { return S().presets().map((p) => p.name); } catch (e) { return []; } };
  const fxIds = () => { try { return S().effects().map((f) => f.id); } catch (e) { return []; } };

  const TOOLS = [
    {
      name: "isoline.guide", title: "Read the Isoline guide",
      description: "Returns the full guide to Isoline: what each tool does, the Studio settings model, effect ids and how colors flow between tools. Read this first if you are unsure.",
      inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: true },
      run: () => I().guide(),
    },
    {
      name: "isoline.open", title: "Open a tool",
      description: "Switches the page to one of Isoline's tools: home, studio (patterns, gradients, effects, motion), palettes (color palettes) or components (design tokens and UI kit).",
      inputSchema: { type: "object", properties: { tool: { type: "string", enum: ROUTES } }, required: ["tool"] },
      run: async ({ tool }) => { await go(tool); return `Opened ${tool}.`; },
    },
    {
      name: "studio.get_design", title: "Describe the Studio design",
      description: "Returns a plain-language description of the current Studio design plus its full settings object, which studio.apply accepts back.",
      inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: true },
      run: () => ({ description: S().describe(), settings: S().state() }),
    },
    {
      name: "studio.apply", title: "Change Studio settings",
      description: "Merges a partial settings object into the Studio design and redraws it. Use studio.get_design to see the shape. Examples: {\"pattern\":\"rings\",\"mode\":\"bands\"}, {\"grad\":{\"type\":\"mesh\",\"colors\":[\"#0e1424\",\"#5b6b9a\",\"#f4f1ec\"]}}, {\"motion\":{\"type\":\"drift\"}}. For effects prefer studio.set_effect.",
      inputSchema: { type: "object", properties: { settings: { type: "object", description: "Partial Studio settings" } }, required: ["settings"] },
      run: async ({ settings }) => { await go("studio"); S().apply(settings || {}); return S().describe(); },
    },
    {
      name: "studio.use_preset", title: "Apply a Studio preset",
      description: "Applies one of the built-in Studio presets by name. Call studio.list with kind \"presets\" for the names and groups.",
      inputSchema: { type: "object", properties: { name: { type: "string", description: "Preset name, for example Prism or Isoline" } }, required: ["name"] },
      run: async ({ name }) => { await go("studio"); if (!S().usePreset(name)) throw new Error(`No preset named ${name}. Known: ${presetNames().join(", ")}`); return S().describe(); },
    },
    {
      name: "studio.list", title: "List presets, generators or effects",
      description: "Lists what the Studio offers. presets: name and group. generators: id, name and the settings that switch to it. effects: id, name, category, defaults, and every option with its type, label, range, step and what it does. settings: every main slider with its settings path, range, step and description, plus the choices for generator, pattern, mode, noise type and motion.",
      inputSchema: { type: "object", properties: { kind: { type: "string", enum: ["presets", "generators", "effects", "settings"] } }, required: ["kind"] }, annotations: { readOnlyHint: true },
      run: ({ kind }) => (kind === "presets" ? S().presets() : kind === "generators" ? S().generators() : kind === "settings" ? S().settings() : S().effects()),
    },
    {
      name: "studio.set_effect", title: "Add, change or remove an effect",
      description: "Turns a Studio effect on or off and sets its options. Effects stack in the order they are added. Call studio.list with kind \"effects\" for ids and option names.",
      inputSchema: { type: "object", properties: { id: { type: "string", description: "Effect id, for example glass, grain, water or voronoi" }, on: { type: "boolean", default: true }, options: { type: "object", description: "Option values for the effect" } }, required: ["id"] },
      run: async ({ id, on = true, options = {} }) => {
        await go("studio");
        const st = S().state();
        if (!st.fx[id]) throw new Error(`Unknown effect ${id}. Known: ${fxIds().join(", ")}`);
        const order = st.fxOrder.filter((x) => x !== id);
        if (on) order.push(id);
        S().apply({ fx: { [id]: { ...st.fx[id], ...options, on } }, fxOrder: order });
        return S().describe();
      },
    },
    {
      name: "studio.roll", title: "Roll a new look",
      description: "Randomizes the Studio design. \"surprise\" draws a new look from the presets; \"variation\" keeps the look and nudges it. Set keepColors to keep the current palette.",
      inputSchema: { type: "object", properties: { kind: { type: "string", enum: ["surprise", "variation"], default: "surprise" }, keepColors: { type: "boolean", default: false } } },
      run: async ({ kind = "surprise", keepColors = false }) => {
        await go("studio");
        if (kind === "variation") S().variation(); else await S().surprise({ keepColors });
        await new Promise((r) => setTimeout(r, 300));
        return S().describe();
      },
    },
    {
      name: "studio.preview", title: "See the Studio design",
      description: "Returns an image of the current Studio design, with its description. Use it to check how a change looks.",
      inputSchema: { type: "object", properties: { width: { type: "integer", minimum: 200, maximum: 1200, default: 640 } } }, annotations: { readOnlyHint: true },
      run: async ({ width = 640 }) => {
        await go("studio");
        const st = S().state(), w = Math.max(200, Math.min(1200, width | 0)), h = Math.round((w * st.h) / st.w);
        const c = await S().snapshot(w, h);
        return { content: [{ type: "text", text: S().describe() }, image(c)] };
      },
    },
    {
      name: "studio.roll_options", title: "Roll several looks to choose from",
      description: "Rolls a few new looks without changing the design and returns an image and description of each, numbered from 1. Look at them, then call studio.pick with the number of the one that looks best, or call this again for more. kind \"surprise\" draws new looks from the presets, \"variation\" nudges the current one. keepColors keeps the current palette.",
      inputSchema: { type: "object", properties: { count: { type: "integer", minimum: 2, maximum: 6, default: 4 }, kind: { type: "string", enum: ["surprise", "variation"], default: "surprise" }, keepColors: { type: "boolean", default: false } } },
      annotations: { readOnlyHint: true },
      run: async ({ count = 4, kind = "surprise", keepColors = false }) => {
        await go("studio");
        const n = Math.max(2, Math.min(6, count | 0)), got = [], pics = [];
        for (let round = 0; got.length < n && round < 3; round++) {
          for (const o of await S().candidates(n - got.length + 1, { kind, keepColors, fast: true })) {
            if (got.length >= n) break;
            const st = o.state, w = 384, h = Math.round((w * st.h) / st.w), t0 = performance.now();
            const pic = await S().render(st, w, h);
            if ((performance.now() - t0) * ((st.w * st.h) / (w * h)) > 6000) continue;
            got.push(o); pics.push(pic);
          }
        }
        if (!got.length) throw new Error("Every roll drew too slowly on this device. Try again or turn on keepColors.");
        options = got;
        const content = [];
        for (const [i, o] of got.entries()) content.push({ type: "text", text: `Option ${i + 1}: ${o.description}` }, image(pics[i]));
        content.push({ type: "text", text: `Call studio.pick with option 1 to ${got.length} to apply one.` });
        return { content };
      },
    },
    {
      name: "studio.pick", title: "Apply a rolled look",
      description: "Applies one of the looks from the last studio.roll_options call, by its number. The previous design stays in the Studio's undo history.",
      inputSchema: { type: "object", properties: { option: { type: "integer", minimum: 1, maximum: 6 } }, required: ["option"] },
      run: async ({ option }) => {
        const o = options[(option | 0) - 1];
        if (!o) throw new Error(options.length ? `Pick a number from 1 to ${options.length}.` : "Call studio.roll_options first.");
        await go("studio");
        S().apply(o.state);
        return S().describe();
      },
    },
    {
      name: "studio.export", title: "Export the Studio design",
      description: "Exports the current design. svg returns the vector markup as text (contours without effects). png downloads an image file to the user's computer at 1 to 4 times the canvas size.",
      inputSchema: { type: "object", properties: { format: { type: "string", enum: ["svg", "png"] }, scale: { type: "integer", minimum: 1, maximum: 4, default: 2 } }, required: ["format"] },
      annotations: { consequentialHint: true },
      run: async ({ format, scale = 2 }) => {
        await go("studio");
        if (format === "svg") { const svg = S().svg(); if (!svg) throw new Error("This design has no vector form. Use png."); return svg; }
        const blob = await S().png(Math.max(1, Math.min(4, scale | 0)));
        save(blob, "isoline.png");
        return `Downloaded isoline.png (${Math.round(blob.size / 1024)} KB).`;
      },
    },
    {
      name: "palettes.get", title: "Read the palette",
      description: "Returns the current palette as hex colors with their names.",
      inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: true },
      run: () => I().palettes.get().map((h) => ({ hex: h, name: I().color.name(h) })),
    },
    {
      name: "palettes.set", title: "Load a palette",
      description: "Loads hex colors into the palette tool. Studio and Components can then use them.",
      inputSchema: { type: "object", properties: { colors: hexList }, required: ["colors"] },
      run: async ({ colors }) => { const hs = colors.map((c) => (c[0] === "#" ? c : "#" + c).toLowerCase()); await go("palettes"); I().palettes.set(hs); return I().palettes.get(); },
    },
    {
      name: "palettes.generate", title: "Generate a palette",
      description: "Rolls new colors in the palette tool, keeping any locked colors. mode picks a color harmony; leave it out for a random one.",
      inputSchema: { type: "object", properties: { mode: { type: "string", enum: (() => { try { return I().palettes.modes(); } catch (e) { return undefined; } })() } } },
      run: async ({ mode }) => { await go("palettes"); I().palettes.generate(mode); return I().palettes.get(); },
    },
    {
      name: "components.get_tokens", title: "Read the design tokens",
      description: "Returns the Components design tokens (type, color, spacing, radius, elevation, motion) as JSON or as CSS variables.",
      inputSchema: { type: "object", properties: { format: { type: "string", enum: ["json", "css"], default: "json" } } }, annotations: { readOnlyHint: true },
      run: ({ format = "json" }) => (format === "css" ? I().components.css() : I().components.tokens()),
    },
    {
      name: "components.get_brief", title: "Read the design brief",
      description: "Returns the design rules and brief for building UI in the current kit. kind \"design\" is for designers, \"dev\" includes code.",
      inputSchema: { type: "object", properties: { kind: { type: "string", enum: ["design", "dev"], default: "dev" } } }, annotations: { readOnlyHint: true },
      run: ({ kind = "dev" }) => I().components.brief(kind),
    },
    {
      name: "components.remix", title: "Roll a new UI kit look",
      description: "Rolls a new Components look (fonts, scale, radius, depth). Pass colors to use them, or leave them out to keep the current palette.",
      inputSchema: { type: "object", properties: { colors: hexList } },
      run: async ({ colors }) => { await go("components"); I().components.remix(colors); return I().components.tokens(); },
    },
  ];

  const toolDefs = () => TOOLS.map(({ run, ...t }) => ({
    ...t,
    async execute(input) { try { return ok(await run(input || {})); } catch (e) { return fail(e); } },
  }));

  const state = { api: null, count: 0 };
  let ctrl = null;
  function register() {
    const mc = document.modelContext || navigator.modelContext;
    if (!mc || state.api) return !!state.api;
    ctrl = new AbortController();
    const defs = toolDefs();
    let n = 0;
    if (typeof mc.registerTool === "function") {
      for (const d of defs) {
        try {
          const r = mc.registerTool(d, { signal: ctrl.signal });
          n++;
          if (r && typeof r.catch === "function") r.catch((e) => console.warn("[Isoline] WebMCP could not register", d.name, e?.message || e));
        } catch (e) { console.warn("[Isoline] WebMCP could not register", d.name, e?.message || e); }
      }
    } else if (typeof mc.provideContext === "function") {
      try { mc.provideContext({ tools: defs }); n = defs.length; } catch (e) { console.warn("[Isoline] WebMCP provideContext failed", e?.message || e); }
    }
    if (!n) return false;
    state.api = document.modelContext ? "document.modelContext" : "navigator.modelContext"; state.count = n;
    document.documentElement.dataset.webmcp = "on";
    console.info(`[Isoline] WebMCP: ${n} tools registered on ${state.api}: ${TOOLS.map((t) => t.name).join(", ")}`);
    root.dispatchEvent(new CustomEvent("isoline:webmcp", { detail: { ...state } }));
    const note = document.querySelector("#aiCopy small");
    if (note) note.textContent = root.I18N?.t?.("WebMCP is on, so your browser's agent can use Isoline directly") ?? "WebMCP is on, so your browser's agent can use Isoline directly";
    return true;
  }

  root.IsolineWebMCP = {
    tools: () => TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations })),
    status: () => ({ supported: !!(document.modelContext || navigator.modelContext), registered: !!state.api, api: state.api, tools: state.count }),
    call: async (name, input) => { const t = TOOLS.find((x) => x.name === name); if (!t) throw new Error("No tool " + name); return t.run(input || {}); },
  };

  if (!register()) {
    console.info("[Isoline] This page offers WebMCP tools, but this browser has no document.modelContext yet. Agents can use window.Isoline instead; see Isoline.guide() or llms.txt.");
    let tries = 0;
    const retry = () => { if (register() || ++tries > 6) return; setTimeout(retry, 600 * tries); };
    setTimeout(retry, 400);
  }
})(window);
