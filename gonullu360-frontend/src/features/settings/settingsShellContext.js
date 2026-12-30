import { createContext } from 'react';

// Ayarlar sayfalarının dış iskeleti. Boşsa STK menüsü ve üst çubuğu kullanılır;
// süper admin paneli aynı sayfaları kendi menüsüyle göstermek için buraya kendi iskeletini verir.
export const SettingsShellContext = createContext(null);
