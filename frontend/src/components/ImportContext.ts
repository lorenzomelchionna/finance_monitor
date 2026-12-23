import { createContext, useContext } from "react";

/** Opens the import dialog, which lives once in the app shell. */
export const ImportContext = createContext<() => void>(() => {});
export const useOpenImport = () => useContext(ImportContext);
