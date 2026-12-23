/**
 * The public website build (`npm run build:public`) leaves out services whose terms do not suit a hosted app:
 * Esri imagery (needs an account) and Nominatim place lookup (discourages use by apps).
 * A copy you download and run yourself includes both.
 */
export const PUBLIC_BUILD: boolean = import.meta.env.VITE_PUBLIC === 'true';
