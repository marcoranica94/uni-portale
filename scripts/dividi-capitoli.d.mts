export interface CapitoloDiviso {
  id: string;
  etichetta: string | null;
  titolo: string;
  pagine: { da: number; a: number } | null;
  sezioni: { id: string; titolo: string }[];
  html: string;
}
export function testoDi(html: string): string;
export function idDa(testo: string): string;
/** Divide un documento di appunti nei suoi capitoli, senza perdere né ripetere pagine. */
export function dividiCapitoli(html: string): CapitoloDiviso[];
