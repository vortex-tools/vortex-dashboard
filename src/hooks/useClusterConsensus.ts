import { API_ENDPOINT } from 'helpers/apiEndpoint';
import {
  ClusterConsensus,
  CohortCut,
  mockClusterConsensus
} from 'helpers/consensusMock';
import { getJson } from 'helpers/http';
import useLiveRefresh from 'hooks/useLiveRefresh';
import { useEffect, useState } from 'react';

/** Re-read this often while visible. */
const REFRESH_MS = 30_000;

/**
 * The cluster's consensus over a window, split by a cohort cut
 * (/cluster/consensus, vortex-data, planned): totals, per-bucket figures,
 * each cohort's and the worst leaders. Until the API serves it, the
 * mockup's placeholder data (`mock` true). Re-read every 30 s.
 */
const useClusterConsensus = (
  windowMinutes: number,
  bucketMinutes: number,
  by: CohortCut
): { data: ClusterConsensus | undefined; mock: boolean } => {
  const [state, setState] = useState<{
    data: ClusterConsensus | undefined;
    mock: boolean;
  }>({ data: undefined, mock: false });
  const load = () =>
    getJson(`${API_ENDPOINT}/cluster/consensus`, {
      windowMinutes,
      bucketMinutes,
      by
    })
      // Not served yet: the placeholder.
      .then(
        j => ({ data: j as ClusterConsensus, mock: false }),
        () => ({
          data: mockClusterConsensus(windowMinutes, bucketMinutes, by),
          mock: true
        })
      )
      .then(setState);
  useEffect(() => {
    setState(s => ({ ...s, data: undefined }));
    void load();
    // load reads the three params.
  }, [windowMinutes, bucketMinutes, by]);
  useLiveRefresh(true, REFRESH_MS, () => void load());
  return state;
};

export default useClusterConsensus;
