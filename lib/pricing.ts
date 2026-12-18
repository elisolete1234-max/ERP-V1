const formatter = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
});
export const euros = (amount: number) => formatter.format(amount);
export const net = (gross: number, vat: number) =>
  Number((gross / (1 + vat / 100)).toFixed(2));
