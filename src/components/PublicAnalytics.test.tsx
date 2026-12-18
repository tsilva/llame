import { render } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PublicAnalytics from "./PublicAnalytics";

const route = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname }));
const origin = "https://llame.tsilva.eu";
const view = () => <StrictMode><PublicAnalytics measurementId="G-TEST123" /></StrictMode>;
const scripts = () => document.head.querySelectorAll('script[src*="googletagmanager.com"]');

afterEach(() => {
  scripts().forEach((el) => el.remove());
  delete window.gtag;
  Reflect.deleteProperty(window, "dataLayer");
  vi.unstubAllGlobals();
  route.pathname = "/";
});

describe("production page views", () => {
  it("counts landing, chat and back once each without recording private URL data", () => {
    vi.stubGlobal("location", { origin, search: "?new=1&prompt=private", hash: "#secret" });
    const { rerender } = render(view());
    for (const path of ["/chat", "/chat/private/model", "/"]) {
      route.pathname = path;
      rerender(view());
    }
    const queue = (window as Window & { dataLayer: IArguments[] }).dataLayer.map(args => Array.from(args));
    expect(scripts()).toHaveLength(1);
    expect(queue.filter(c => c[0] === "config")).toHaveLength(1);
    expect(queue.find(c => c[0] === "config")?.[2]).toMatchObject({ send_page_view: false });
    expect(queue.filter(c => c[1] === "page_view").map(c => c[2].page_location))
      .toEqual([origin + "/", origin + "/chat", origin + "/"]);
    expect(JSON.stringify(queue)).not.toMatch(/private|secret|prompt|new=1/);
  });

  it.each(["https://preview.invalid", "http://localhost"])("ignores %s", (host) => {
    vi.stubGlobal("location", { origin: host });
    render(view());
    expect(scripts()).toHaveLength(0);
    expect(window.gtag).toBeUndefined();
  });

  it.each([{ doNotTrack: "1" }, { globalPrivacyControl: true }])("honors browser privacy signals", signal => {
    vi.stubGlobal("location", { origin });
    vi.stubGlobal("navigator", signal);
    render(view());
    expect(window.gtag).toBeUndefined();
  });
});
