/** Metro gives an image's asset ID (assets/wallets: the wallets' own marks, docs/brand/third-party, unaltered). */
declare module '*.png' {
  const asset: number;
  export default asset;
}
