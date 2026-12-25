/** An error whose message is safe and useful to show the user. */
export class UserError extends Error {
  constructor(message: string, public readonly status = 409) {
    super(message);
  }
}
