import fs from "node:fs";
const agent = fs.readFileSync(new URL("../agent.js", import.meta.url), "utf8");
const guide = agent.slice(agent.indexOf("const GUIDE = `") + 15, agent.indexOf("`;", agent.indexOf("const GUIDE = `")));
const win = { Isoline: { guide: () => guide, palettes: { modes: () => [] } }, Studio: { presets: () => [], effects: () => [] } };
const src = fs.readFileSync(new URL("../webmcp.js", import.meta.url), "utf8").replace("})(window);", "return root.IsolineWebMCP; })(win);");
const fn = new Function("win", "document", "navigator", "console", "setTimeout", "CustomEvent", "AbortController", "return " + src);
const api = fn(win, { documentElement: { dataset: {} } }, {}, { info() {}, warn() {} }, () => 0, class {}, class { constructor() { this.signal = {}; } });
const tools = api.tools().map((t) => `### ${t.name}\n${t.description}\nInput: \`${JSON.stringify(t.inputSchema)}\`${t.annotations?.readOnlyHint ? "\nRead only." : ""}`).join("\n\n");
const out = `# Isoline

> Patterns, gradients and motion, color palettes, and design tokens, all in the browser. Built to be driven by AI agents through WebMCP.

App: https://ultimultigamer.github.io/isoline/

## For agents
- If your browser supports WebMCP, the tools below are registered on document.modelContext when the page loads.
- If it does not, run JavaScript in the page instead: IsolineWebMCP.tools() lists the same tools and await IsolineWebMCP.call(name, input) runs one. The lower-level window.Isoline API is described in the guide.

## WebMCP tools

${tools}

## Guide

${guide.replace(/^# Isoline agent guide\n\n/, "")}`;
fs.writeFileSync(new URL("../llms.txt", import.meta.url), out);
console.log("llms.txt", out.length, "chars");
