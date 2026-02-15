import { createContext, useContext } from 'react';

const TerminalStateContext = createContext(null);

export function useTerminalState() {
  const ctx = useContext(TerminalStateContext);
  if (!ctx) throw new Error('useTerminalState must be used within TerminalStateProvider');
  return ctx;
}

export default TerminalStateContext;
