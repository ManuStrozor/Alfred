/** Display-only mask for monetary values including JSX text assembled from
 * multiple primitive children. Does not alter data or form inputs. */
export function maskMoneyText(s:string):string{
 return s.replace(/[−+-]?\d+(?:(?:[\u0020\u00a0\u202f])\d{3})*(?:[,.]\d{1,2})?[\u0020\u00a0\u202f]*(?:€|EUR\b)/g,'••• €');
}
