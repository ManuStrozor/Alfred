import type {BudgetSliceLabel} from '../data/budgetDistribution.ts';
export const donutColors=(light:boolean):Record<BudgetSliceLabel,string>=>({
 Besoins:light?'#0369a1':'#22d3ee',Envies:light?'#a16207':'#facc15','Épargne':light?'#047857':'#34d399',Dette:light?'#64748b':'#8794ad','À classer':light?'#c2410c':'#fb923c',Reste:light?'#6d28d9':'#a78bfa'
});
