import { getClientVersion, saveClientVersion } from "./storage";
import { TutaClient } from "./tuta/http";

/** Create an API client that reuses the cached live client version. */
export async function createClient(accessToken = ""): Promise<TutaClient> {
  const clientVersion = await getClientVersion();
  return new TutaClient({
    accessToken,
    clientVersion,
    onClientVersion: (version) => {
      void saveClientVersion(version);
    },
  });
}
