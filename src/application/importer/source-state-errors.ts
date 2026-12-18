/** Thrown by `TeamSourceState.read` when the caller is not a club admin (42501). */
export class SourceStateDenied extends Error {
  constructor() {
    super("Reading the team state is not allowed");
    this.name = "SourceStateDenied";
  }
}

/** Thrown by `TeamSourceState.read` when the team does not exist (P0002). */
export class SourceStateNotFound extends Error {
  constructor() {
    super("The team was not found");
    this.name = "SourceStateNotFound";
  }
}
