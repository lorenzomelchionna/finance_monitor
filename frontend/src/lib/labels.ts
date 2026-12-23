/** Italian names for the composition keys, which come from the data
 * source in English. Unknown keys are shown as they are. */
const NAMES: Record<string, string> = {
  "United States": "Stati Uniti", France: "Francia", Taiwan: "Taiwan", Germany: "Germania",
  "South Korea": "Corea del Sud", Japan: "Giappone", "United Kingdom": "Regno Unito", China: "Cina",
  Italy: "Italia", Switzerland: "Svizzera", Netherlands: "Paesi Bassi", Spain: "Spagna",
  Canada: "Canada", Belgium: "Belgio", Sweden: "Svezia", Finland: "Finlandia", Brazil: "Brasile",
  Portugal: "Portogallo", Ireland: "Irlanda", "Saudi Arabia": "Arabia Saudita",
  "South Africa": "Sudafrica", Denmark: "Danimarca", Mexico: "Messico", Malaysia: "Malesia",
  Norway: "Norvegia", Poland: "Polonia", Thailand: "Thailandia", Greece: "Grecia",
  Turkey: "Turchia", "New Zealand": "Nuova Zelanda", "United Arab Emirates": "Emirati Arabi Uniti",
  Technology: "Tecnologia", Financials: "Finanza", Industrials: "Industria",
  "Consumer Discretionary": "Beni voluttuari", "Consumer Staples": "Beni di prima necessità",
  Telecommunication: "Telecomunicazioni", "Health Care": "Sanità", Energy: "Energia",
  "Basic Materials": "Materie prime", Utilities: "Servizi pubblici", "Real Estate": "Immobiliare",
};

export const OTHER = "Other";

export function compositionLabel(key: string): string {
  return key === OTHER ? "Altro" : (NAMES[key] ?? key);
}
