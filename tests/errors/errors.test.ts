import { describe, expect, it } from "vitest";
import UserError from "../../src/errors/UserError.js";
import UserNotInVoiceChannelError from "../../src/errors/UserNotInVoiceChannelError.js";

// Characterization tests for custom user errors before migrating them to TypeScript.
describe("User errors", () => {
  it("UserError keeps name and message", () => {
    const err = new UserError("bad input");

    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("UserError");
    expect(err.message).toBe("bad input");
  });

  // Constructor currently ignores any passed message and always uses the fixed text.
  it("UserNotInVoiceChannelError extends UserError with fixed message", () => {
    const err = new UserNotInVoiceChannelError("ignored");

    expect(err).toBeInstanceOf(UserError);
    expect(err.name).toBe("UserNotInVoiceChannelError");
    expect(err.message).toBe("You are not in a voice channel");
  });
});
