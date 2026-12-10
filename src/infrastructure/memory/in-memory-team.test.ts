import { describeSquadStoreContract } from "@/application/team/squad-store.contract";

import { createInMemoryTeam } from "./in-memory-team";

describeSquadStoreContract("in-memory team store", () => createInMemoryTeam());
