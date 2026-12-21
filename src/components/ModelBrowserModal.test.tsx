import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_MODEL, getModelSelection } from "@/lib/constants";
import { ModelBrowserModal } from "./ModelBrowserModal";

function openPicker() {
  const onSelectModel = vi.fn();
  render(<ModelBrowserModal isOpen onClose={vi.fn()} onSelectModel={onSelectModel}
    currentModelId={DEFAULT_MODEL} device="webgpu" webgpuSupported />);
  return onSelectModel;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("model picker", () => {
  it("shows lightweight options offline and keeps details separate from selection", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const select = openPicker();
    const lightweight = screen.getByRole("heading", { name: "Lightweight chat" }).parentElement!;
    expect(within(lightweight).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByLabelText("Search models")).toHaveFocus();
    expect(screen.getByRole("button", { name: /Selected Qwen3\.5 0\.8B/ })).toBeDisabled();
    const details = screen.getByRole("button", { name: "Details for Gemma 3 270M" });
    fireEvent.click(details);
    expect(within(details.closest("li")!).getByText(/Not verified in llame/)).toBeVisible();
    expect(select).not.toHaveBeenCalled();
    const id = "HuggingFaceTB/SmolLM2-135M-Instruct";
    fireEvent.click(screen.getByRole("button", { name: /Use model SmolLM2 135M/ }));
    expect(select).toHaveBeenCalledWith(getModelSelection(id), "260 MB");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps local matches above Hub results and deduplicates pinned entries", async () => {
    const id = "HuggingFaceTB/SmolLM2-135M-Instruct";
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(
      [id, "example/SmolLM2-360M-Instruct"].map(id => ({
        id, tags: ["onnx"], pipeline_tag: "text-generation", config: { model_type: "llama" },
      })),
    )));
    vi.stubGlobal("fetch", fetch);
    openPicker();
    fireEvent.change(screen.getByLabelText("Search models"), { target: { value: "SmolLM2" } });
    expect(await screen.findByText("SmolLM2-360M-Instruct")).toBeVisible();
    expect(screen.getAllByRole("button", { name: /Use model SmolLM2 135M/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Back to picks" }));
    expect(screen.getByLabelText("Search models")).toHaveValue("");
    expect(screen.queryByText("SmolLM2-360M-Instruct")).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("can page past unrelated Hub entries and filter out unknown memory requirements", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response("[]", {
        headers: { Link: '<https://huggingface.co/api/models?cursor=more>; rel="next"' },
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify([
        { id: "example/Tiny-Chat", tags: ["onnx"], pipeline_tag: "text-generation" },
      ])));
    vi.stubGlobal("fetch", fetch);
    openPicker();
    fireEvent.click(screen.getByRole("button", { name: "Browse Hugging Face" }));
    fireEvent.click(await screen.findByRole("button", { name: "Show more models" }));
    expect(await screen.findByText("Tiny-Chat")).toBeVisible();
    expect(fetch.mock.calls[1][0]).toContain("cursor=more");
    fireEvent.click(screen.getByRole("button", { name: "Filter and sort" }));
    fireEvent.click(screen.getByLabelText("Likely to fit this device"));
    expect(screen.queryByText("Tiny-Chat")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clear device filter" }));
    expect(screen.getByText("Tiny-Chat")).toBeVisible();
  });
});
