/** Thrown by `TeamSourceStore.add` when the team already has source links (unique violation): never overwritten. */
export class SourceAlreadyRegistered extends Error {
  constructor() {
    super("The team already has source links");
    this.name = "SourceAlreadyRegistered";
  }
}
