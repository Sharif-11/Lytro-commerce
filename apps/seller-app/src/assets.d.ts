/**
 * Metro gives an image's asset ID (assets/wallets: the wallets' own marks, docs/brand/third-party, unaltered;
 * assets/sign-in: Google's and Facebook's marks as the sketch draws them; assets/welcome: O-01b's photos).
 */
declare module '*.png' {
  const asset: number;
  export default asset;
}

declare module '*.jpg' {
  const asset: number;
  export default asset;
}
