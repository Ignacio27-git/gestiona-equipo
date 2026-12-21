import { RecordingClaimLostError, type RecordingClaimStore } from "@/application/match/recording-claim";

interface Claim {
  holder: string | null;
  epoch: number;
}

/**
 * In-memory `RecordingClaimStore` for tests, with the same epoch rules as the SQL functions: a claim or takeover
 * raises the epoch, a release keeps it, and a stale token throws `RecordingClaimLostError`.
 */
export function createInMemoryRecordingClaims(): RecordingClaimStore {
  const matches = new Map<string, Claim>();
  const stateOf = (matchId: string): Claim => {
    const state = matches.get(matchId) ?? { holder: null, epoch: 0 };
    matches.set(matchId, state);
    return state;
  };

  return {
    async claim(matchId, deviceId) {
      const state = stateOf(matchId);
      if (state.holder === null) {
        state.holder = deviceId;
        state.epoch += 1;
        return { status: "granted", epoch: state.epoch };
      }
      if (state.holder === deviceId) return { status: "granted", epoch: state.epoch };
      return { status: "held-by-other", epoch: state.epoch, claimedAt: null, syncedAt: null };
    },
    async takeOver(matchId, deviceId, expectedEpoch) {
      const state = stateOf(matchId);
      if (state.epoch !== expectedEpoch) throw new RecordingClaimLostError();
      state.holder = deviceId;
      state.epoch += 1;
      return { epoch: state.epoch };
    },
    async release(matchId, deviceId, epoch) {
      const state = stateOf(matchId);
      if (state.holder !== deviceId || state.epoch !== epoch) throw new RecordingClaimLostError();
      state.holder = null;
    },
  };
}
