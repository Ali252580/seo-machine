import { createElement } from "react";
import { runInNewContext } from "node:vm";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { StartupScreen, startupScript } from "./StartupScreen";

function simulate() {
  const panel = { setAttribute: vi.fn() };
  const location = { origin: "https://site.test", reload: vi.fn() };
  const document = {
    getElementById: vi.fn<() => typeof panel | null>(() => panel),
  };
  class Script {
    type = "module";
    src = location.origin + "/assets/index.hash.js";
  }
  const timeouts: Array<() => void> = [];
  const storage = new Map<string, string>();
  let error: (e: { target: unknown }) => void = vi.fn();
  runInNewContext(startupScript, {
    URL,
    document,
    location,
    HTMLScriptElement: Script,
    sessionStorage: {
      getItem: storage.get.bind(storage),
      setItem: storage.set.bind(storage),
    },
    setTimeout: (fn: () => void) => timeouts.push(fn),
    addEventListener: (type: string, fn: typeof error) => {
      if (type === "error") error = fn;
    },
  });
  return { panel, location, document, Script, timeout: timeouts[0], error };
}
it("renders an initial status and a same-page retry link without a working app bundle", () => {
  const shell = renderToStaticMarkup(createElement(StartupScreen));
  expect(shell).toContain('role="status"');
  expect(shell).toContain('href=""');
  const app = simulate();
  app.timeout();
  expect(app.panel.setAttribute).toHaveBeenCalledWith("data-delayed", "");
  expect(app.location.reload).not.toHaveBeenCalled();
});
it("only retries a failed local entry module once before hydration", () => {
  const app = simulate();
  const script = new app.Script();
  app.error({ target: { src: script.src } });
  app.error({
    target: Object.assign(new app.Script(), {
      src: "https://outside.test/assets/test.js",
    }),
  });
  expect(app.location.reload).not.toHaveBeenCalled();
  app.error({ target: script });
  app.error({ target: script });
  expect(app.location.reload).toHaveBeenCalledTimes(1);
  const loaded = simulate();
  loaded.document.getElementById.mockReturnValue(null);
  loaded.error({ target: new loaded.Script() });
  expect(loaded.location.reload).not.toHaveBeenCalled();
});
