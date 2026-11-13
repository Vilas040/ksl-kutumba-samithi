import { createContext, useContext } from 'react';
import { useAdminNotes } from '../hooks/useAdminNotes';

const AdminNotesContext = createContext(null);

export function AdminNotesProvider({ children }) {
  const adminNotesState = useAdminNotes();

  return (
    <AdminNotesContext.Provider value={adminNotesState}>
      {children}
    </AdminNotesContext.Provider>
  );
}

export function useAdminNotesContext() {
  const ctx = useContext(AdminNotesContext);
  if (!ctx) {
    throw new Error('useAdminNotesContext must be used within an AdminNotesProvider');
  }
  return ctx;
}

