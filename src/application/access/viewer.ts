/** The signed-in person as the server knows them; the admin flag is independent of team memberships (TA-4). */
export interface Viewer {
  readonly userId: string;
  readonly isClubAdmin: boolean;
}
