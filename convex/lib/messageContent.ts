// Shared message validation for both channel messages and direct messages
// (spec Assumptions: plain text only, reasonable length limit). Keeping
// this in one place means channel and DM messages can never drift apart
// on validation rules (contracts/direct-messages.md: "same shape and
// validation as messages.*").
export const MAX_MESSAGE_LENGTH = 4000;

export function validateMessageContent(content: string): string {
  const trimmed = content.trim();
  if (trimmed.length === 0) {
    throw new Error("Message cannot be empty");
  }
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    throw new Error(
      `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer`,
    );
  }
  return trimmed;
}
