import { useState, useEffect, useCallback, useRef } from 'react';

export default function useGit(projectPath) {
  const [status, setStatus] = useState(null);
  const [log, setLog] = useState([]);
  const [loading, setLoading] = useState(true);
  const intervalRef = useRef(null);

  const refresh = useCallback(async () => {
    if (!projectPath) return;
    try {
      const [statusData, logData] = await Promise.all([
        window.api.gitStatus(projectPath),
        window.api.gitLog(projectPath),
      ]);
      setStatus(statusData);
      setLog(logData);
    } catch (e) {
      setStatus({ isRepo: false, error: e.message });
      setLog([]);
    } finally {
      setLoading(false);
    }
  }, [projectPath]);

  useEffect(() => {
    setLoading(true);
    refresh();

    intervalRef.current = setInterval(refresh, 5000);
    return () => clearInterval(intervalRef.current);
  }, [refresh]);

  return { status, log, loading, refresh };
}
