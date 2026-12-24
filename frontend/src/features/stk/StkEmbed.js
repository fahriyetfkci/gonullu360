import { createContext, useContext } from 'react';

// Kendi menüsü ve üst çubuğu olan sayfalar Gönüllü Koordinatörü panelinde (StkLayout) açıldığında true olur;
// o zaman Sidebar ve Navbar görünmez, menüyü ve üst çubuğu StkLayout verir.
export const StkEmbedContext = createContext(false);
export const useStkEmbedded = () => useContext(StkEmbedContext);
