/**
 * Component-level send-message smoke test (constitution Principle VI):
 * exercises the real MessageComposer component code — typing into the
 * input and submitting the form — with the Convex mutation hook mocked
 * at the convex/react boundary (no backend in jsdom).
 *
 * @vitest-environment jsdom
 */
import { describe, expect, test, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Id } from "../../convex/_generated/dataModel";

const { mutationSpy } = vi.hoisted(() => ({
  mutationSpy: vi.fn().mockResolvedValue(null),
}));

// MessageComposer calls useMutation twice (messages.send and, via
// useTypingIndicator, typingIndicators.setTyping); both get the same spy
// and are told apart below by their argument shapes.
vi.mock("convex/react", () => ({
  useMutation: () => mutationSpy,
}));

import { MessageComposer } from "../../src/components/chat/MessageComposer";

const CHANNEL_ID = "channel-under-test" as Id<"channels">;

describe("MessageComposer (smoke)", () => {
  test("typing and submitting sends the message and clears the input", async () => {
    render(
      <MessageComposer
        scope={{ scopeType: "channel", scopeId: CHANNEL_ID }}
        placeholder="Message #general"
      />,
    );
    const input = screen.getByLabelText("Message");

    await userEvent.type(input, "hello from the smoke test");
    expect(input).toHaveValue("hello from the smoke test");

    // Typing emitted at least one throttled typing signal.
    expect(
      mutationSpy.mock.calls.some(
        ([args]) =>
          args?.scopeType === "channel" && args?.scopeId === CHANNEL_ID,
      ),
    ).toBe(true);

    fireEvent.submit(input.closest("form")!);

    expect(
      mutationSpy.mock.calls.some(
        ([args]) =>
          args?.channelId === CHANNEL_ID &&
          args?.content === "hello from the smoke test",
      ),
    ).toBe(true);
    expect(input).toHaveValue("");
  });

  test("submitting an empty draft sends nothing", () => {
    mutationSpy.mockClear();
    render(
      <MessageComposer
        scope={{ scopeType: "channel", scopeId: CHANNEL_ID }}
        placeholder="Message #general"
      />,
    );
    const input = screen.getByLabelText("Message");

    fireEvent.submit(input.closest("form")!);

    expect(
      mutationSpy.mock.calls.some(([args]) => args?.content !== undefined),
    ).toBe(false);
  });
});
