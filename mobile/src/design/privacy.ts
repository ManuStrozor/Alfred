/** Display-only privacy: mask explicit monetary tokens, not numbers in
 * account names, dates, counts, percentages, ratios or identifiers.
 * Monetary inputs are marked explicitly, never inferred from keyboard type. */
const amount=String.raw`(?:[+−-][ \u00a0\u202f]*)?\d+(?:[ \u00a0\u202f]\d{3})*(?:[,.]\d{1,2})?`;
// Capture the separator instead of using lookbehind (Hermes compatibility).
const boundary=String.raw`(^|[^\p{L}\p{N}.,/−+\-])`;
const currency=String.raw`[ \u00a0\u202f]*(?:€|EUR\b|euros?\b)`;
// Alfred's monetary formatter and bank feedback always place the unit after
// the number. Do not treat currency codes or symbols preceding identifiers
// or counts as amounts; doing so could even mask numbers on a second pass.
const token=new RegExp(boundary+amount+currency,'giu');
export function maskMoneyText(s:string):string{
 return s.replace(token,'$1••• €');
}
export function displayMoneyText(s:string,hide:boolean):string{return hide?maskMoneyText(s):s;}
/** Native secure editing keeps the original value and callbacks intact.
 * Numeric dates, rates, thresholds in %, counts and secret inputs are distinct. */
export function monetaryInputPrivacy(hide:boolean,monetary:boolean,alreadySecure=false){
 const masked=hide&&monetary;
 return {secureTextEntry:alreadySecure||masked,masked};
}
