import React, {useId, useState} from 'react';
import {Banknote, Coins, CreditCard, Landmark, Smartphone, TrendingUp, Wallet} from './icons';
import {getInitials} from '../lib/format';
import {
  CATEGORY_COLOR_META,
  type AccountType,
  type CategoryColor,
} from '../types/finance';

export type AccountBrandId =
  | 'gotyme'
  | 'maribank'
  | 'seabank'
  | 'gcash'
  | 'maya'
  | 'bpi'
  | 'bdo'
  | 'unionbank'
  | 'metrobank'
  | 'rcbc'
  | 'securitybank'
  | 'landbank'
  | 'pnb'
  | 'chinabank'
  | 'eastwest'
  | 'psbank'
  | 'cimb'
  | 'tonik'
  | 'ownbank'
  | 'komo'
  | 'diskartech'
  | 'unobank'
  | 'netbank'
  | 'shopeepay'
  | 'grabpay'
  | 'wise'
  | 'paypal'
  | 'revolut'
  | 'ibkr'
  | 'gotrade'
  | 'dragonfi'
  | 'col'
  | 'binance'
  | 'coinbase'
  | 'coinsph'
  | 'pagibig'
  | 'atome'
  | 'billease'
  | 'tala'
  | 'homecredit'
  | 'juanhand'
  | 'lazada'
  | 'beep'
  | 'autosweep'
  | 'easytrip'
  | 'filipay'
  | 'cash'
  | 'sunlife'
  | 'prulife'
  | 'fwd'
  | 'allianz'
  | 'axa'
  | 'insularlife'
  | 'bdolife'
  | 'bpiaia'
  | 'manulife'
  | 'aia'
  | 'singlife'
  | 'cocolife'
  | 'maxicare'
  | 'intellicare'
  | 'medicard'
  | 'icare'
  | 'philcare'
  | 'pacificcross'
  | 'pioneer'
  | 'pga'
  | 'malayan'
  | 'standardinsurance'
  | 'stronghold'
  | 'bpims'
  | 'uniondigital'
  | 'ofbank'
  | 'salmon'
  | 'banko'
  | 'aub'
  | 'bankcom'
  | 'pbcom'
  | 'maybank'
  | 'hsbc'
  | 'sterling'
  | 'palawanpay'
  | 'payoneer'
  | 'sbfinance'
  | 'cashalo'
  | 'revicredit'
  | 'oona'
  | 'avega'
  | 'etiqa'
  | 'philhealth'
  | 'sss'
  | 'firstmetrosec'
  | 'aaaequities'
  | 'invesko'
  | 'atram'
  | 'seedbox'
  | 'pdax'
  | 'bybit'
  | 'okx'
  | 'bingx'
  | 'hyperliquid'
  | 'metamask'
  | 'ledger'
  // International Fintech, Payroll, Banks, Brokers & Crypto
  | 'airwallex'
  | 'deel'
  | 'mercury'
  | 'stripe'
  | 'remitly'
  | 'worldremit'
  | 'westernunion'
  | 'cashapp'
  | 'venmo'
  | 'alipay'
  | 'wechatpay'
  | 'chase'
  | 'bofa'
  | 'wellsfargo'
  | 'capitalone'
  | 'amex'
  | 'citibank'
  | 'scb'
  | 'barclays'
  | 'monzo'
  | 'starling'
  | 'n26'
  | 'dbs'
  | 'ocbc'
  | 'uob'
  | 'mufg'
  | 'commbank'
  | 'schwab'
  | 'fidelity'
  | 'vanguard'
  | 'robinhood'
  | 'etoro'
  | 'trading212'
  | 'webull'
  | 'moomoo'
  | 'tigerbrokers'
  | 'kraken'
  | 'bitget'
  | 'cryptocom'
  | 'phantom'
  | 'trezor'
  | 'suica'
  | 'ezlink';

interface BrandMatcher {
  id: AccountBrandId;
  label: string;
  patterns: RegExp[];
}

const BRAND_MATCHERS: BrandMatcher[] = [
  {id: 'gotyme', label: 'GoTyme Bank', patterns: [/\bgotyme\b/, /\bgo\s*tyme\b/]},
  {
    id: 'maribank',
    label: 'MariBank',
    patterns: [/\bmaribank\b/, /\bmari\s*bank\b/, /\bseabank\b/, /\bsea\s*bank\b/],
  },
  {id: 'gcash', label: 'GCash', patterns: [/\bgcash\b/, /\bg-?cash\b/, /\bgloan\b/, /\bggives\b/, /\bgcredit\b/]},
  {id: 'maya', label: 'Maya', patterns: [/\bmaya\b/, /\bpaymaya\b/]},
  {id: 'bpiaia', label: 'BPI AIA', patterns: [/\bbpi\s*aia\b/, /\bbpi-?philam\b/]},
  {id: 'bpims', label: 'BPI/MS', patterns: [/\bbpi\/?ms\b/, /\bbpi\s*ms\b/]},
  {id: 'bdolife', label: 'BDO Life', patterns: [/\bbdo\s*life\b/]},
  {id: 'banko', label: 'BanKo', patterns: [/\bbanko\b/, /\blegazpi\s*savings\b/]},
  {id: 'bpi', label: 'BPI', patterns: [/\bbpi\b/, /bank of the philippine islands/, /\bvybe\b/, /\brobinsons\s*bank\b/, /\brbank\b/]},
  {id: 'bdo', label: 'BDO', patterns: [/\bbdo\b/, /\bbdo unibank\b/]},
  {id: 'uniondigital', label: 'UnionDigital Bank', patterns: [/\buniondigital\b/, /\bunion\s*digital\b/]},
  {id: 'unionbank', label: 'UnionBank', patterns: [/\bunionbank\b/, /\bunion\s*bank\b/, /\bubp\b/]},
  {id: 'metrobank', label: 'Metrobank', patterns: [/\bmetrobank\b/, /\bmetro\s*bank\b/, /\bmbtc\b/]},
  {id: 'rcbc', label: 'RCBC', patterns: [/\brcbc\b/, /\brizal commercial\b/, /\bpulz\b/]},
  {id: 'sbfinance', label: 'SB Finance', patterns: [/\bsb\s*finance\b/]},
  {id: 'securitybank', label: 'Security Bank', patterns: [/\bsecurity\s*bank\b/, /\bsecbank\b/]},
  {id: 'landbank', label: 'LANDBANK', patterns: [/\blandbank\b/, /\bland\s*bank\b/, /\blbp\b/, /\bucpb\b/]},
  {id: 'ofbank', label: 'OFBank', patterns: [/\bofbank\b/, /overseas\s*filipino\s*bank/]},
  {id: 'pnb', label: 'PNB', patterns: [/\bpnb\b/, /philippine national bank/]},
  {id: 'chinabank', label: 'Chinabank', patterns: [/\bchinabank\b/, /\bchina\s*bank\b/]},
  {id: 'eastwest', label: 'EastWest Bank', patterns: [/\beastwest\b/, /\beast\s*west\b/]},
  {id: 'psbank', label: 'PSBank', patterns: [/\bpsbank\b/, /\bps\s*bank\b/]},
  {id: 'aub', label: 'AUB', patterns: [/\baub\b/, /asia\s*united\s*bank/]},
  {id: 'bankcom', label: 'Bank of Commerce', patterns: [/\bbank\s*of\s*commerce\b/, /\bbankcom\b/]},
  {id: 'pbcom', label: 'PBCom', patterns: [/\bpbcom\b/]},
  {id: 'maybank', label: 'Maybank PH', patterns: [/\bmaybank\b/]},
  {id: 'hsbc', label: 'HSBC PH', patterns: [/\bhsbc\b/]},
  {id: 'sterling', label: 'Sterling Bank of Asia', patterns: [/\bsterling\s*bank\b/]},
  {id: 'revicredit', label: 'Revi Credit', patterns: [/\brevi\s*credit\b/, /\brevi\b/]},
  {id: 'cimb', label: 'CIMB Bank PH', patterns: [/\bcimb\b/, /\bgsave\b/]},
  {id: 'tonik', label: 'Tonik Digital Bank', patterns: [/\btonik\b/]},
  {id: 'ownbank', label: 'OwnBank', patterns: [/\bownbank\b/, /\bown\s*bank\b/]},
  {id: 'salmon', label: 'Salmon', patterns: [/\bsalmon\b/]},
  {id: 'komo', label: 'Komo', patterns: [/\bkomo\b/]},
  {id: 'diskartech', label: 'DiskarTech', patterns: [/\bdiskartech\b/]},
  {id: 'unobank', label: 'UNO Digital Bank', patterns: [/\bunobank\b/, /\buno\s*digital\b/, /\buno\s*bank\b/]},
  {id: 'netbank', label: 'Netbank Mobile', patterns: [/\bnetbank\b/]},
  {id: 'shopeepay', label: 'ShopeePay', patterns: [/\bshopeepay\b/, /\bshopee\b/, /\bspaylater\b/, /\bsloan\b/]},
  {id: 'grabpay', label: 'GrabPay', patterns: [/\bgrabpay\b/, /\bgrab\s*pay\b/]},
  {id: 'palawanpay', label: 'PalawanPay', patterns: [/\bpalawanpay\b/, /\bpalawan\s*pay\b/]},
  {id: 'wise', label: 'Wise', patterns: [/\bwise\b/, /\btransferwise\b/]},
  {id: 'paypal', label: 'PayPal', patterns: [/\bpaypal\b/]},
  {id: 'payoneer', label: 'Payoneer', patterns: [/\bpayoneer\b/]},
  {id: 'revolut', label: 'Revolut', patterns: [/\brevolut\b/]},
  {id: 'firstmetrosec', label: 'FirstMetroSec', patterns: [/\bfirstmetrosec\b/, /\bfirst\s*metro\b/]},
  {id: 'aaaequities', label: 'AAA Equities', patterns: [/\baaa\s*equities\b/]},
  {id: 'ibkr', label: 'IBKR', patterns: [/\bibkr\b/, /interactive\s*brokers/]},
  {id: 'gotrade', label: 'GoTrade', patterns: [/\bgotrade\b/]},
  {id: 'invesko', label: 'Invesko', patterns: [/\binvesko\b/]},
  {id: 'dragonfi', label: 'DragonFi', patterns: [/\bdragonfi\b/]},
  {id: 'col', label: 'COL Financial', patterns: [/\bcol\s*financial\b/, /\bcol\b/]},
  {id: 'atram', label: 'ATRAM', patterns: [/\batram\b/]},
  {id: 'seedbox', label: 'Seedbox', patterns: [/\bseedbox\b/]},
  {id: 'pdax', label: 'PDAX', patterns: [/\bpdax\b/]},
  {id: 'bybit', label: 'Bybit', patterns: [/\bbybit\b/]},
  {id: 'okx', label: 'OKX', patterns: [/\bokx\b/]},
  {id: 'bingx', label: 'BingX', patterns: [/\bbingx\b/]},
  {id: 'hyperliquid', label: 'Hyperliquid', patterns: [/\bhyperliquid\b/]},
  {id: 'metamask', label: 'MetaMask', patterns: [/\bmetamask\b/]},
  {id: 'ledger', label: 'Ledger', patterns: [/\bledger\b/]},
  {id: 'binance', label: 'Binance', patterns: [/\bbinance\b/]},
  {id: 'coinbase', label: 'Coinbase', patterns: [/\bcoinbase\b/]},
  {id: 'coinsph', label: 'Coins.ph', patterns: [/\bcoins\.?ph\b/, /\bcoins\s*pro\b/]},
  {id: 'pagibig', label: 'Pag-IBIG MP2', patterns: [/pag-?ibig/, /\bmp2\b/]},
  {id: 'atome', label: 'Atome', patterns: [/\batome\b/]},
  {id: 'billease', label: 'BillEase', patterns: [/\bbillease\b/, /\bbill\s*ease\b/]},
  {id: 'tala', label: 'Tala', patterns: [/\btala\b/]},
  {id: 'homecredit', label: 'Home Credit', patterns: [/\bhome\s*credit\b/]},
  {id: 'cashalo', label: 'Cashalo', patterns: [/\bcashalo\b/]},
  {id: 'juanhand', label: 'JuanHand', patterns: [/\bjuanhand\b/, /\bjuan\s*hand\b/]},
  {id: 'lazada', label: 'Lazada', patterns: [/\blazada\b/, /\blazpaylater\b/]},
  {id: 'beep', label: 'Beep Card', patterns: [/\bbeep\b/]},
  {id: 'autosweep', label: 'Autosweep RFID', patterns: [/\bautosweep\b/]},
  {id: 'easytrip', label: 'Easytrip RFID', patterns: [/\beasytrip\b/]},
  {id: 'filipay', label: 'FILIPAY Card', patterns: [/\bfilipay\b/]},
  {id: 'suica', label: 'Suica / PASMO', patterns: [/\bsuica\b/, /\bpasmo\b/, /\bicoca\b/]},
  {id: 'ezlink', label: 'EZ-Link / SimplyGo', patterns: [/\bez-?link\b/, /\bsimplygo\b/]},
  // International Fintech, Multi-Currency & Remote Payroll
  {id: 'airwallex', label: 'Airwallex', patterns: [/\bairwallex\b/]},
  {id: 'deel', label: 'Deel', patterns: [/\bdeel\b/]},
  {id: 'mercury', label: 'Mercury', patterns: [/\bmercury\b/]},
  {id: 'stripe', label: 'Stripe', patterns: [/\bstripe\b/]},
  {id: 'remitly', label: 'Remitly', patterns: [/\bremitly\b/]},
  {id: 'worldremit', label: 'WorldRemit', patterns: [/\bworldremit\b/, /\bworld\s*remit\b/]},
  {id: 'westernunion', label: 'Western Union', patterns: [/western\s*union/]},
  {id: 'cashapp', label: 'Cash App', patterns: [/\bcash\s*app\b/, /\bcashapp\b/]},
  {id: 'venmo', label: 'Venmo', patterns: [/\bvenmo\b/]},
  {id: 'alipay', label: 'Alipay', patterns: [/\balipay\b/]},
  {id: 'wechatpay', label: 'WeChat Pay', patterns: [/\bwechat\b/]},
  // International Banks & Cards
  {id: 'chase', label: 'Chase', patterns: [/\bchase\b/, /\bjpmorgan\b/]},
  {id: 'bofa', label: 'Bank of America', patterns: [/bank\s*of\s*america/, /\bbofa\b/]},
  {id: 'wellsfargo', label: 'Wells Fargo', patterns: [/wells\s*fargo/]},
  {id: 'capitalone', label: 'Capital One', patterns: [/capital\s*one/]},
  {id: 'amex', label: 'American Express', patterns: [/american\s*express/, /\bamex\b/]},
  {id: 'citibank', label: 'Citi', patterns: [/\bcitibank\b/, /\bciti\b/]},
  {id: 'scb', label: 'Standard Chartered', patterns: [/standard\s*chartered/, /\bscb\b/]},
  {id: 'barclays', label: 'Barclays', patterns: [/\bbarclays\b/]},
  {id: 'monzo', label: 'Monzo', patterns: [/\bmonzo\b/]},
  {id: 'starling', label: 'Starling Bank', patterns: [/\bstarling\b/]},
  {id: 'n26', label: 'N26', patterns: [/\bn26\b/]},
  {id: 'dbs', label: 'DBS / POSB', patterns: [/\bdbs\b/, /\bposb\b/]},
  {id: 'ocbc', label: 'OCBC', patterns: [/\bocbc\b/]},
  {id: 'uob', label: 'UOB', patterns: [/\buob\b/, /united\s*overseas\s*bank/]},
  {id: 'mufg', label: 'MUFG', patterns: [/\bmufg\b/]},
  {id: 'commbank', label: 'CommBank', patterns: [/\bcommbank\b/, /commonwealth\s*bank/]},
  // International Brokers & Crypto
  {id: 'schwab', label: 'Charles Schwab', patterns: [/\bschwab\b/]},
  {id: 'fidelity', label: 'Fidelity', patterns: [/\bfidelity\b/]},
  {id: 'vanguard', label: 'Vanguard', patterns: [/\bvanguard\b/]},
  {id: 'robinhood', label: 'Robinhood', patterns: [/\brobinhood\b/]},
  {id: 'etoro', label: 'eToro', patterns: [/\betoro\b/, /\be-toro\b/]},
  {id: 'trading212', label: 'Trading 212', patterns: [/trading\s*212/]},
  {id: 'webull', label: 'Webull', patterns: [/\bwebull\b/]},
  {id: 'moomoo', label: 'Moomoo', patterns: [/\bmoomoo\b/]},
  {id: 'tigerbrokers', label: 'Tiger Brokers', patterns: [/tiger\s*brokers/]},
  {id: 'kraken', label: 'Kraken', patterns: [/\bkraken\b/]},
  {id: 'bitget', label: 'Bitget', patterns: [/\bbitget\b/]},
  {id: 'cryptocom', label: 'Crypto.com', patterns: [/crypto\.com/, /\bcryptocom\b/]},
  {id: 'phantom', label: 'Phantom', patterns: [/\bphantom\b/]},
  {id: 'trezor', label: 'Trezor', patterns: [/\btrezor\b/]},
  // PH Insurance & HMO Providers
  {id: 'sunlife', label: 'Sun Life', patterns: [/\bsun\s*life\b/, /\bsunlife\b/]},
  {id: 'prulife', label: 'Pru Life UK', patterns: [/\bpru\s*life\b/, /\bprulife\b/]},
  {id: 'fwd', label: 'FWD', patterns: [/\bfwd\b/]},
  {id: 'allianz', label: 'Allianz PNB Life', patterns: [/\ballianz\b/]},
  {id: 'axa', label: 'AXA Philippines', patterns: [/\baxa\b/]},
  {id: 'insularlife', label: 'InLife', patterns: [/\binsular\s*life\b/, /\binlife\b/]},
  {id: 'manulife', label: 'Manulife', patterns: [/\bmanulife\b/]},
  {id: 'aia', label: 'AIA Philippines', patterns: [/\baia\b/, /\bphilam\b/]},
  {id: 'singlife', label: 'Singlife Philippines', patterns: [/\bsinglife\b/]},
  {id: 'oona', label: 'Oona Insurance', patterns: [/\boona\b/, /\bmapfre\b/]},
  {id: 'cocolife', label: 'Cocolife', patterns: [/\bcocolife\b/]},
  {id: 'maxicare', label: 'Maxicare', patterns: [/\bmaxicare\b/]},
  {id: 'intellicare', label: 'Intellicare', patterns: [/\bintellicare\b/]},
  {id: 'medicard', label: 'MediCard', patterns: [/\bmedicard\b/]},
  {id: 'icare', label: 'iCare', patterns: [/\bicare\b/, /\binsular\s*health\b/]},
  {id: 'philcare', label: 'PhilCare', patterns: [/\bphilcare\b/]},
  {id: 'avega', label: 'Avega', patterns: [/\bavega\b/]},
  {id: 'etiqa', label: 'Etiqa', patterns: [/\betiqa\b/]},
  {id: 'pacificcross', label: 'Pacific Cross', patterns: [/\bpacific\s*cross\b/]},
  {id: 'philhealth', label: 'PhilHealth', patterns: [/\bphilhealth\b/, /\bphil\s*health\b/]},
  {id: 'sss', label: 'SSS', patterns: [/\bsss\b/, /social\s*security\s*system/]},
  {id: 'pioneer', label: 'Pioneer Insurance', patterns: [/\bpioneer\b/]},
  {id: 'pga', label: 'Prudential Guarantee', patterns: [/\bpga\b/, /\bprudential\s*guarantee\b/]},
  {id: 'malayan', label: 'Malayan Insurance', patterns: [/\bmalayan\b/]},
  {id: 'standardinsurance', label: 'Standard Insurance', patterns: [/\bstandard\s*insurance\b/]},
  {id: 'stronghold', label: 'Stronghold Insurance', patterns: [/\bstronghold\b/]},
];

const BRAND_LOGO_FILES: Partial<Record<AccountBrandId, string>> = {
  gotyme: '/logos/gotyme.webp',
  maribank: '/logos/maribank.webp',
  seabank: '/logos/maribank.webp',
  gcash: '/logos/gcash.webp',
  maya: '/logos/maya.webp',
  bpi: '/logos/bpi.webp',
  bdo: '/logos/bdo.webp',
  unionbank: '/logos/unionbank.webp',
  metrobank: '/logos/metrobank.webp',
  rcbc: '/logos/rcbc.webp',
  securitybank: '/logos/securitybank.webp',
  landbank: '/logos/landbank.webp',
  pnb: '/logos/pnb.webp',
  chinabank: '/logos/chinabank.webp',
  eastwest: '/logos/eastwest.webp',
  psbank: '/logos/psbank.webp',
  cimb: '/logos/cimb.webp',
  tonik: '/logos/tonik.webp',
  ownbank: '/logos/ownbank.webp',
  komo: '/logos/komo.webp',
  diskartech: '/logos/diskartech.webp',
  unobank: '/logos/unobank.webp',
  netbank: '/logos/netbank.webp',
  shopeepay: '/logos/shopeepay.webp',
  grabpay: '/logos/grabpay.webp',
  wise: '/logos/wise.webp',
  paypal: '/logos/paypal.webp',
  revolut: '/logos/revolut.webp',
  ibkr: '/logos/ibkr.webp',
  gotrade: '/logos/gotrade.webp',
  dragonfi: '/logos/dragonfi.webp',
  col: '/logos/col.webp',
  binance: '/logos/binance.webp',
  coinbase: '/logos/coinbase.webp',
  coinsph: '/logos/coinsph.webp',
  pagibig: '/logos/pagibig.webp',
  atome: '/logos/atome.webp',
  billease: '/logos/billease.webp',
  tala: '/logos/tala.webp',
  homecredit: '/logos/homecredit.webp',
  juanhand: '/logos/juanhand.webp',
  lazada: '/logos/lazada.webp',
};

export function resolveAccountBrand(input: {
  name?: string;
  institution?: string;
  preset?: string;
  accountType?: AccountType;
}): AccountBrandId | null {
  // Prefer explicit name & institution so renamed accounts immediately show the new brand
  const primaryText = `${input.name ?? ''} ${input.institution ?? ''}`.toLowerCase();
  for (const brand of BRAND_MATCHERS) {
    if (brand.patterns.some((re) => re.test(primaryText))) {
      return brand.id;
    }
  }

  // Fallback to preset id
  const presetText = (input.preset ?? '').toLowerCase();
  for (const brand of BRAND_MATCHERS) {
    if (brand.id === presetText || brand.patterns.some((re) => re.test(presetText))) {
      return brand.id;
    }
  }

  // Physical cash / petty cash
  if (
    input.accountType === 'cash' ||
    /\bcash\b|\bwallet\b|\bpetty\b/.test(primaryText) ||
    presetText === 'cash'
  ) {
    return 'cash';
  }

  return null;
}

export function getBrandLabel(brandId: AccountBrandId | null): string | null {
  if (!brandId) return null;
  if (brandId === 'cash') return 'Physical Cash';
  return BRAND_MATCHERS.find((b) => b.id === brandId)?.label ?? null;
}

const INSURANCE_SVG_SPECS: Partial<
  Record<AccountBrandId, {bg: string; fg: string; accent?: string; text: string; size?: number}>
> = {
  sunlife: {bg: '#FFCB05', fg: '#003946', accent: '#FFFFFF', text: 'SUN', size: 12.5},
  prulife: {bg: '#ED1B2E', fg: '#FFFFFF', text: 'PRU', size: 12.5},
  fwd: {bg: '#E87722', fg: '#FFFFFF', text: 'FWD', size: 12},
  allianz: {bg: '#003781', fg: '#FFFFFF', accent: '#60A5FA', text: 'ALZ', size: 12},
  axa: {bg: '#00008F', fg: '#FFFFFF', accent: '#FF1721', text: 'AXA', size: 12.5},
  insularlife: {bg: '#004B87', fg: '#FFFFFF', accent: '#FACC15', text: 'InL', size: 13},
  bdolife: {bg: '#0038A8', fg: '#FFCB05', text: 'BDO', size: 12},
  bpiaia: {bg: '#B11116', fg: '#FFFFFF', accent: '#FCD116', text: 'AIA', size: 12.5},
  manulife: {bg: '#00A758', fg: '#FFFFFF', text: 'ML', size: 14},
  aia: {bg: '#D31145', fg: '#FFFFFF', text: 'AIA', size: 12.5},
  singlife: {bg: '#E60028', fg: '#FFFFFF', text: 'SL', size: 14},
  cocolife: {bg: '#0056A3', fg: '#FFFFFF', accent: '#38BDF8', text: 'CL', size: 14},
  maxicare: {bg: '#0055A5', fg: '#FFFFFF', accent: '#7AC143', text: 'MX', size: 14},
  intellicare: {bg: '#0066B3', fg: '#FFFFFF', accent: '#00A99D', text: 'IC', size: 14},
  medicard: {bg: '#0072CE', fg: '#FFFFFF', accent: '#E31837', text: 'MC', size: 13.5},
  icare: {bg: '#008C95', fg: '#FFFFFF', accent: '#FACC15', text: 'iC', size: 14.5},
  philcare: {bg: '#00A651', fg: '#FFFFFF', text: 'PC', size: 14},
  pacificcross: {bg: '#004A8F', fg: '#FFFFFF', accent: '#EF4444', text: 'PX', size: 14},
  pioneer: {bg: '#0B3D91', fg: '#FFFFFF', accent: '#F59E0B', text: 'PI', size: 14},
  pga: {bg: '#1B365D', fg: '#FACC15', text: 'PGA', size: 12},
  malayan: {bg: '#003087', fg: '#FFFFFF', accent: '#D52B1E', text: 'MLY', size: 11.5},
  standardinsurance: {bg: '#004F9F', fg: '#FFFFFF', text: 'SI', size: 14.5},
  stronghold: {bg: '#1E3A8A', fg: '#FDE047', text: 'SH', size: 14},
  bpims: {bg: '#A6192E', fg: '#FFFFFF', accent: '#F59E0B', text: 'MS', size: 13.5},
};

const renderBrandSvg = (brand: AccountBrandId, uid: string): React.ReactNode => {
  const ins = INSURANCE_SVG_SPECS[brand];
  if (ins) {
    return (
      <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
        <rect width="40" height="40" fill={ins.bg} />
        {ins.accent && <rect x="0" y="34" width="40" height="6" fill={ins.accent} />}
        <text
          x="20"
          y={ins.accent ? '22.5' : '24.5'}
          textAnchor="middle"
          fill={ins.fg}
          fontFamily="Lexend, Figtree, sans-serif"
          fontWeight="800"
          fontSize={ins.size ?? 13}
          letterSpacing="-0.4"
        >
          {ins.text}
        </text>
      </svg>
    );
  }
  switch (brand) {
    case 'gotyme':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#00E5F5" />
          <text
            x="20"
            y="18.5"
            textAnchor="middle"
            fill="#0A1922"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="11.5"
            letterSpacing="-0.5"
          >
            GO
          </text>
          <text
            x="20"
            y="29.5"
            textAnchor="middle"
            fill="#0A1922"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="700"
            fontSize="9.5"
            letterSpacing="-0.3"
          >
            tyme
          </text>
        </svg>
      );

    case 'maribank':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#FFFFFF" />
          <circle cx="20" cy="18.5" r="10.5" fill="none" stroke="#F15A24" strokeWidth="2.8" />
          <path
            d="M14.8 23.2V14.4L20 19.6L25.2 14.4V23.2"
            fill="none"
            stroke="#F15A24"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M11 29.8C13.8 28 16.5 28 20 29.6C23.5 31.2 26.2 31.2 29 29.4"
            fill="none"
            stroke="#0E63C4"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M13.5 33.4C15.8 32.1 17.8 32.1 20 33.2C22.2 34.3 24.4 34.3 26.5 33"
            fill="none"
            stroke="#2B8AE8"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'seabank': {
      const gradId = `mb_${uid}`;
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FF6B35" />
              <stop offset="100%" stopColor="#E14616" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <path
            d="M9.5 25.5V14.5L15.2 21.8L20 14.5L24.8 21.8L30.5 14.5V25.5"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M10.5 30.2C13.6 28.4 16.7 28.4 20 30C23.3 31.6 26.4 31.6 29.5 29.8"
            fill="none"
            stroke="#FFD4C2"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      );
    }

    case 'gcash': {
      const gradId = `gc_${uid}`;
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#008BFF" />
              <stop offset="100%" stopColor="#0066E5" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <path
            d="M26.5 20H19.5V23.2H23.2C22.4 25.4 20.3 26.9 17.8 26.9C14.3 26.9 11.6 24.1 11.6 20.4C11.6 16.7 14.3 13.9 17.8 13.9C19.8 13.9 21.5 14.7 22.6 16L25.2 13.5C23.4 11.6 20.8 10.5 17.8 10.5C12.3 10.5 8 14.9 8 20.4C8 25.9 12.3 30.3 17.8 30.3C23.1 30.3 27 26.4 27 20.9C27 20.5 26.9 20.2 26.5 20Z"
            fill="#FFFFFF"
          />
          <path
            d="M28.5 15.8C30.2 17.4 31.1 19.6 31.1 22"
            fill="none"
            stroke="#7DD3FF"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <path
            d="M27.4 12.2C30.6 14.4 32.8 18 33.2 22.1"
            fill="none"
            stroke="#7DD3FF"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.7"
          />
        </svg>
      );
    }

    case 'maya':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0B1117" />
          <text
            x="20"
            y="24"
            textAnchor="middle"
            fill="#2FF29E"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="12.5"
            letterSpacing="-0.6"
          >
            maya
          </text>
        </svg>
      );

    case 'bpi':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#9E1B32" />
          <rect x="7" y="29" width="26" height="2.4" rx="1.2" fill="#E6B84C" />
          <text
            x="20"
            y="24.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="13.5"
            letterSpacing="0.4"
          >
            BPI
          </text>
        </svg>
      );

    case 'bdo':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0033A0" />
          <text
            x="20"
            y="24.5"
            textAnchor="middle"
            fill="#FDB913"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="13.5"
            letterSpacing="0.2"
          >
            BDO
          </text>
        </svg>
      );

    case 'unionbank': {
      const gradId = `ub_${uid}`;
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FF7A00" />
              <stop offset="100%" stopColor="#F25C00" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <text
            x="20"
            y="24.8"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="14.5"
            letterSpacing="-0.4"
          >
            UB
          </text>
        </svg>
      );
    }

    case 'metrobank':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#004C97" />
          <path
            d="M10.5 28V13.5L20 22.5L29.5 13.5V28"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="10.5" y="9.2" width="19" height="2" rx="1" fill="#63B3FF" />
        </svg>
      );

    case 'rcbc':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#005BAC" />
          <polygon
            points="20,7.5 31,13.8 31,26.2 20,32.5 9,26.2 9,13.8"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <text
            x="20"
            y="23"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="8.8"
            letterSpacing="0.2"
          >
            RCBC
          </text>
        </svg>
      );

    case 'securitybank':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0055A5" />
          <path d="M12 24.5L20 11L28 24.5H22.5L20 19.5L17.5 24.5H12Z" fill="#FFFFFF" />
          <path d="M14.5 27.5H25.5L20 32.5L14.5 27.5Z" fill="#7AC143" />
        </svg>
      );

    case 'landbank':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#006837" />
          <rect
            x="13"
            y="13"
            width="14"
            height="14"
            rx="2.5"
            transform="rotate(45 20 20)"
            fill="none"
            stroke="#F4C430"
            strokeWidth="2.6"
          />
          <circle cx="20" cy="20" r="3.2" fill="#FFFFFF" />
        </svg>
      );

    case 'pnb':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#003087" />
          <rect x="7" y="29" width="26" height="2.4" rx="1.2" fill="#E31837" />
          <text
            x="20"
            y="24.2"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="12.5"
            letterSpacing="0.3"
          >
            PNB
          </text>
        </svg>
      );

    case 'chinabank':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#C8102E" />
          <circle cx="20" cy="20" r="10.5" fill="none" stroke="#FFFFFF" strokeWidth="2.6" />
          <rect x="16.2" y="16.2" width="7.6" height="7.6" rx="1" fill="#F4C430" />
        </svg>
      );

    case 'eastwest':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#5C2D91" />
          <path d="M20 8.5L23.5 16.5L31.5 20L23.5 23.5L20 31.5L16.5 23.5L8.5 20L16.5 16.5Z" fill="#00C4B3" />
          <circle cx="20" cy="20" r="3.4" fill="#FFFFFF" />
        </svg>
      );

    case 'psbank':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#004A99" />
          <text
            x="20"
            y="24.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="13.5"
          >
            PSB
          </text>
        </svg>
      );

    case 'cimb':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#ED1C24" />
          <path
            d="M11 13.5L21 20L11 26.5V13.5ZM20.5 13.5L30.5 20L20.5 26.5V13.5Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'tonik':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#6C2BD9" />
          <text
            x="20"
            y="24"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="11.5"
            letterSpacing="-0.4"
          >
            tonik
          </text>
        </svg>
      );

    case 'ownbank':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0B2545" />
          <circle cx="20" cy="20" r="9.5" fill="none" stroke="#38BDF8" strokeWidth="3.2" />
          <circle cx="20" cy="20" r="3.4" fill="#FFFFFF" />
        </svg>
      );

    case 'komo':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#00A88F" />
          <path
            d="M14 11.5V28.5M26.5 11.5L15.8 20L26.5 28.5"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'diskartech':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0052CC" />
          <text
            x="20"
            y="24.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="13.5"
          >
            DT
          </text>
        </svg>
      );

    case 'unobank':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#4F2D99" />
          <text
            x="20"
            y="24.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="12"
            letterSpacing="0.3"
          >
            UNO
          </text>
        </svg>
      );

    case 'netbank':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#163A6B" />
          <path
            d="M13 28V12L27 28V12"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'shopeepay':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#EE4D2D" />
          <path
            d="M15.5 14C15.5 11.2 17.5 9.2 20 9.2C22.5 9.2 24.5 11.2 24.5 14"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <rect x="11.5" y="14" width="17" height="16.5" rx="3" fill="none" stroke="#FFFFFF" strokeWidth="2.4" />
          <text
            x="20"
            y="26"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="10.5"
          >
            S
          </text>
        </svg>
      );

    case 'grabpay':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#00B14F" />
          <text
            x="20"
            y="24.2"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="12"
            letterSpacing="-0.4"
          >
            Grab
          </text>
        </svg>
      );

    case 'wise':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#9FE870" />
          <path
            d="M13 12.5H27L22.2 19.2H26.5L17.2 29.5L19.4 21.8H12.5L16.8 16.2H13V12.5Z"
            fill="#163300"
          />
        </svg>
      );

    case 'paypal':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#003087" />
          <text
            x="17.5"
            y="25.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontStyle="italic"
            fontWeight="800"
            fontSize="17"
          >
            P
          </text>
          <text
            x="23.5"
            y="28.5"
            textAnchor="middle"
            fill="#00AEEF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontStyle="italic"
            fontWeight="800"
            fontSize="15"
          >
            P
          </text>
        </svg>
      );

    case 'revolut':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#111820" />
          <text
            x="20"
            y="26.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="18"
          >
            R
          </text>
        </svg>
      );

    case 'ibkr':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#141C25" />
          <path d="M12 29L20.5 11V29H12Z" fill="#D81F26" />
          <circle cx="25.5" cy="24.5" r="4" fill="#D81F26" />
        </svg>
      );

    case 'gotrade':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#00C896" />
          <path
            d="M12 25L20 13.5L28 25H23.2L20 20L16.8 25H12Z"
            fill="#06281F"
          />
        </svg>
      );

    case 'dragonfi':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#1A1F2B" />
          <path
            d="M11 26.5L17.5 20L21.5 23.5L29 13.5"
            fill="none"
            stroke="#F25C3B"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M23.5 13.5H29V19"
            fill="none"
            stroke="#F25C3B"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'col':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#004B87" />
          <text
            x="20"
            y="24.2"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="12"
            letterSpacing="0.4"
          >
            COL
          </text>
        </svg>
      );

    case 'binance':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#181A20" />
          <path
            d="M20 9.5L24.2 13.7L20 17.9L15.8 13.7L20 9.5ZM20 22.1L24.2 26.3L20 30.5L15.8 26.3L20 22.1ZM13.7 15.8L16.8 18.9L13.7 22L10.6 18.9L13.7 15.8ZM26.3 15.8L29.4 18.9L26.3 22L23.2 18.9L26.3 15.8ZM20 16.9L23.1 20L20 23.1L16.9 20L20 16.9Z"
            fill="#F3BA2F"
          />
        </svg>
      );

    case 'coinbase':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0052FF" />
          <path
            d="M25.6 24.4C24.3 26.2 22.3 27.3 19.9 27.3C15.9 27.3 12.7 24.1 12.7 20C12.7 15.9 15.9 12.7 19.9 12.7C22.3 12.7 24.3 13.8 25.6 15.6"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'coinsph':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#1D4ED8" />
          <circle cx="20" cy="20" r="9.5" fill="none" stroke="#FACC15" strokeWidth="3" />
          <text
            x="20"
            y="24"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="11.5"
          >
            ₱
          </text>
        </svg>
      );

    case 'pagibig':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0047AB" />
          <path
            d="M11 20L20 11.5L29 20V29H11V20Z"
            fill="none"
            stroke="#FACC15"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <rect x="17.5" y="21.5" width="5" height="7.5" fill="#FFFFFF" />
        </svg>
      );

    case 'atome':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#F2F763" />
          <text
            x="20"
            y="26"
            textAnchor="middle"
            fill="#111820"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="17"
          >
            A
          </text>
        </svg>
      );

    case 'billease':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#2563EB" />
          <text
            x="20"
            y="25.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="13.5"
          >
            BE
          </text>
        </svg>
      );

    case 'tala':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#11242E" />
          <circle cx="20" cy="20" r="8" fill="#20BEC6" />
        </svg>
      );

    case 'homecredit':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#E11931" />
          <text
            x="20"
            y="25"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="12.5"
          >
            HC
          </text>
        </svg>
      );

    case 'juanhand':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#3B82F6" />
          <text
            x="20"
            y="25"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="13"
          >
            JH
          </text>
        </svg>
      );

    case 'lazada':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0F146D" />
          <text
            x="20"
            y="25"
            textAnchor="middle"
            fill="#F36D00"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="13.5"
          >
            Laz
          </text>
        </svg>
      );

    case 'beep':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#172554" />
          <circle cx="29" cy="11" r="6" fill="#38BDF8" fillOpacity="0.22" />
          <text
            x="20"
            y="24"
            textAnchor="middle"
            fill="#F8FAFC"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="11.5"
            letterSpacing="-0.3"
          >
            beep
          </text>
          <rect x="11" y="28.5" width="18" height="2.4" rx="1.2" fill="#38BDF8" />
        </svg>
      );

    case 'autosweep':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#065F46" />
          <text
            x="20"
            y="19"
            textAnchor="middle"
            fill="#ECFDF5"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="10.5"
          >
            AUTO
          </text>
          <text
            x="20"
            y="29.5"
            textAnchor="middle"
            fill="#6EE7B7"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="700"
            fontSize="7.5"
          >
            SWEEP
          </text>
        </svg>
      );

    case 'easytrip':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0369A1" />
          <text
            x="20"
            y="19"
            textAnchor="middle"
            fill="#F0F9FF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="10.5"
          >
            EASY
          </text>
          <text
            x="20"
            y="29.5"
            textAnchor="middle"
            fill="#FDE047"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="700"
            fontSize="8"
          >
            TRIP
          </text>
        </svg>
      );

    case 'filipay':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0F766E" />
          <text
            x="20"
            y="24.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="11.5"
          >
            FILI
          </text>
        </svg>
      );

    case 'cash':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#E6F4EE" />
          <rect x="8.5" y="13" width="23" height="14" rx="3" fill="#1F7A5A" />
          <circle cx="20" cy="20" r="3.6" fill="#E6F4EE" />
          <circle cx="12.5" cy="20" r="1.2" fill="#8CD7B9" />
          <circle cx="27.5" cy="20" r="1.2" fill="#8CD7B9" />
        </svg>
      );

    default: {
      const BADGE_MAP: Partial<
        Record<AccountBrandId, {bg: string; fg: string; text: string; accent?: string; fs?: number}>
      > = {
        uniondigital: {bg: '#EA580C', fg: '#FFFFFF', text: 'UD', accent: '#FDBA74'},
        ofbank: {bg: '#0D7A43', fg: '#FFFFFF', text: 'OFB', accent: '#FACC15', fs: 11},
        salmon: {bg: '#F45D48', fg: '#FFFFFF', text: 'SLM', accent: '#FFD2CA', fs: 10.5},
        banko: {bg: '#B91C1C', fg: '#FFFFFF', text: 'BK', accent: '#FDE047'},
        aub: {bg: '#B42318', fg: '#FFFFFF', text: 'AUB', accent: '#FDE68A', fs: 11},
        bankcom: {bg: '#991B1B', fg: '#FFFFFF', text: 'BC', accent: '#FCA5A5'},
        pbcom: {bg: '#1D4ED8', fg: '#FFFFFF', text: 'PB', accent: '#F87171'},
        maybank: {bg: '#FFC800', fg: '#111827', text: 'MB', accent: '#111827'},
        hsbc: {bg: '#DB0011', fg: '#FFFFFF', text: 'HSBC', fs: 9.5},
        sterling: {bg: '#1E3A8A', fg: '#FFFFFF', text: 'SBA', accent: '#F59E0B', fs: 11},
        palawanpay: {bg: '#047857', fg: '#FFFFFF', text: 'PP', accent: '#FACC15'},
        payoneer: {bg: '#FF4800', fg: '#FFFFFF', text: 'PY', accent: '#FDE047'},
        sbfinance: {bg: '#0055A5', fg: '#FFFFFF', text: 'SBF', accent: '#38BDF8', fs: 11},
        cashalo: {bg: '#0D9488', fg: '#FFFFFF', text: 'CSH', accent: '#99F6E4', fs: 10.5},
        revicredit: {bg: '#C8102E', fg: '#FFFFFF', text: 'RV', accent: '#FCA5A5'},
        oona: {bg: '#E11D48', fg: '#FFFFFF', text: 'oo', accent: '#FDA4AF', fs: 15},
        avega: {bg: '#0284C7', fg: '#FFFFFF', text: 'AVG', accent: '#BAE6FD', fs: 10.5},
        etiqa: {bg: '#F5B800', fg: '#111827', text: 'ETQ', fs: 10.5},
        philhealth: {bg: '#15803D', fg: '#FFFFFF', text: 'PH', accent: '#FACC15'},
        sss: {bg: '#004E98', fg: '#FFFFFF', text: 'SSS', accent: '#FACC15', fs: 11},
        firstmetrosec: {bg: '#004C97', fg: '#FFFFFF', text: 'FMS', accent: '#63B3FF', fs: 11},
        aaaequities: {bg: '#0F2540', fg: '#FFFFFF', text: 'AAA', accent: '#38BDF8', fs: 11},
        invesko: {bg: '#5B4CE2', fg: '#FFFFFF', text: 'IV', accent: '#C4B5FD'},
        atram: {bg: '#1E3A5F', fg: '#FFFFFF', text: 'AT', accent: '#F59E0B'},
        seedbox: {bg: '#15803D', fg: '#FFFFFF', text: 'SB', accent: '#86EFAC'},
        pdax: {bg: '#10243E', fg: '#38BDF8', text: 'PDX', fs: 10.5},
        bybit: {bg: '#17181E', fg: '#F7A600', text: 'BY'},
        okx: {bg: '#111111', fg: '#FFFFFF', text: 'OKX', fs: 10.5},
        bingx: {bg: '#1D5BFF', fg: '#FFFFFF', text: 'BX', accent: '#93C5FD'},
        hyperliquid: {bg: '#0D2622', fg: '#7CEAD4', text: 'HL'},
        metamask: {bg: '#F6851B', fg: '#FFFFFF', text: 'MM'},
        ledger: {bg: '#171717', fg: '#FFFFFF', text: 'LDG', fs: 10.5},
        // International Fintech, Multi-Currency & Remote Payroll
        airwallex: {bg: '#1A1D21', fg: '#FFFFFF', accent: '#612FFF', text: 'AWX', fs: 10},
        deel: {bg: '#15357A', fg: '#FFFFFF', accent: '#60A5FA', text: 'deel', fs: 11},
        mercury: {bg: '#16161D', fg: '#FFFFFF', accent: '#7C86FF', text: 'MC', fs: 13},
        stripe: {bg: '#635BFF', fg: '#FFFFFF', text: 'S', fs: 18},
        remitly: {bg: '#1E2D5F', fg: '#FFFFFF', accent: '#38BDF8', text: 'RM', fs: 13},
        worldremit: {bg: '#4C1D95', fg: '#FFFFFF', accent: '#EC4899', text: 'WR', fs: 13},
        westernunion: {bg: '#FFDD00', fg: '#111111', text: 'WU', fs: 13.5},
        cashapp: {bg: '#00D632', fg: '#FFFFFF', text: '$', fs: 19},
        venmo: {bg: '#008CFF', fg: '#FFFFFF', text: 'V', fs: 17},
        alipay: {bg: '#1677FF', fg: '#FFFFFF', text: '支', fs: 16},
        wechatpay: {bg: '#07C160', fg: '#FFFFFF', text: 'WX', fs: 13},
        // International Banks & Cards
        chase: {bg: '#117ACA', fg: '#FFFFFF', accent: '#0A4B8F', text: 'CH', fs: 13.5},
        bofa: {bg: '#E31837', fg: '#FFFFFF', accent: '#012169', text: 'BofA', fs: 9.5},
        wellsfargo: {bg: '#D71E28', fg: '#FFCD41', text: 'WF', fs: 13.5},
        capitalone: {bg: '#004879', fg: '#FFFFFF', accent: '#D03027', text: 'C1', fs: 14},
        amex: {bg: '#006FCF', fg: '#FFFFFF', text: 'AMEX', fs: 9.5},
        citibank: {bg: '#003B70', fg: '#FFFFFF', accent: '#EE1C25', text: 'citi', fs: 12},
        scb: {bg: '#0F5499', fg: '#FFFFFF', accent: '#38D200', text: 'SC', fs: 14},
        barclays: {bg: '#00AEEF', fg: '#FFFFFF', text: 'BC', fs: 14},
        monzo: {bg: '#FF4F40', fg: '#FFFFFF', accent: '#14233C', text: 'M', fs: 16},
        starling: {bg: '#6935D3', fg: '#FFFFFF', accent: '#2DD4BF', text: 'ST', fs: 13.5},
        n26: {bg: '#36A18B', fg: '#FFFFFF', text: 'N26', fs: 11.5},
        dbs: {bg: '#E31837', fg: '#FFFFFF', accent: '#111827', text: 'DBS', fs: 11.5},
        ocbc: {bg: '#ED1C24', fg: '#FFFFFF', text: 'OCBC', fs: 9.5},
        uob: {bg: '#0033A0', fg: '#FFFFFF', accent: '#E31837', text: 'UOB', fs: 11.5},
        mufg: {bg: '#E60012', fg: '#FFFFFF', text: 'MUFG', fs: 9},
        commbank: {bg: '#FFCC00', fg: '#111111', text: 'CBA', fs: 11},
        // International Brokers & Crypto
        schwab: {bg: '#00A0DF', fg: '#FFFFFF', text: 'CS', fs: 14},
        fidelity: {bg: '#4B8B3B', fg: '#FFFFFF', accent: '#D9F99D', text: 'FID', fs: 11.5},
        vanguard: {bg: '#96151D', fg: '#FFFFFF', text: 'VG', fs: 14},
        robinhood: {bg: '#00C805', fg: '#111827', text: 'RH', fs: 13.5},
        etoro: {bg: '#13C636', fg: '#FFFFFF', text: 'eT', fs: 14},
        trading212: {bg: '#00A7E1', fg: '#FFFFFF', text: '212', fs: 12},
        webull: {bg: '#0E5FE6', fg: '#FFFFFF', accent: '#93C5FD', text: 'WB', fs: 13},
        moomoo: {bg: '#FF6900', fg: '#FFFFFF', text: 'MM', fs: 13},
        tigerbrokers: {bg: '#FFD100', fg: '#111827', text: 'TB', fs: 13.5},
        kraken: {bg: '#5741D9', fg: '#FFFFFF', text: 'KR', fs: 13.5},
        bitget: {bg: '#00C8D7', fg: '#091A22', text: 'BG', fs: 13.5},
        cryptocom: {bg: '#002D74', fg: '#FFFFFF', accent: '#38BDF8', text: 'CDC', fs: 11},
        phantom: {bg: '#AB9FF2', fg: '#1D1836', text: 'PH', fs: 13.5},
        trezor: {bg: '#0F6148', fg: '#FFFFFF', text: 'TRZ', fs: 11},
        suica: {bg: '#16A34A', fg: '#FFFFFF', accent: '#DCFCE7', text: 'IC', fs: 14},
        ezlink: {bg: '#7C3AED', fg: '#FFFFFF', accent: '#FACC15', text: 'EZ', fs: 14},
      };
      const meta = BADGE_MAP[brand] ?? {bg: '#5B45C6', fg: '#FFFFFF', text: brand.slice(0, 2).toUpperCase()};
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill={meta.bg} />
          {meta.accent && <rect x="0" y="34" width="40" height="6" fill={meta.accent} opacity="0.9" />}
          <text
            x="20"
            y="24.2"
            textAnchor="middle"
            fill={meta.fg}
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize={meta.fs ?? 13}
            letterSpacing="-0.4"
          >
            {meta.text}
          </text>
        </svg>
      );
    }
  }
};

export interface AccountLogoProps {
  name?: string;
  institution?: string;
  preset?: string;
  accountType?: AccountType;
  isCreditCard?: boolean;
  color?: CategoryColor;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP: Record<NonNullable<AccountLogoProps['size']>, {box: string; icon: string; px: number}> = {
  xs: {box: 'h-5 w-5 rounded-md', icon: 'h-3 w-3', px: 20},
  sm: {box: 'h-9 w-9 rounded-xl', icon: 'h-4 w-4', px: 36},
  md: {box: 'h-10 w-10 rounded-2xl', icon: 'h-4.5 w-4.5', px: 40},
  lg: {box: 'h-11 w-11 rounded-2xl', icon: 'h-5 w-5', px: 44},
};

export const AccountLogo: React.FC<AccountLogoProps> = ({
  name,
  institution,
  preset,
  accountType,
  isCreditCard = false,
  color = 'teal',
  size = 'lg',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const brand = resolveAccountBrand({name, institution, preset, accountType});
  const dims = SIZE_MAP[size];
  const logoSrc = brand ? BRAND_LOGO_FILES[brand] : undefined;

  if (brand) {
    const showOfficialImage = Boolean(logoSrc && failedSrc !== logoSrc);
    const isDarkLogoMark = brand === 'maya';
    return (
      <span
        className={`icon-squircle relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none ${
          isDarkLogoMark ? 'dark:bg-[#1E2530]' : ''
        } ${dims.box} ${className}`}
      >
        {showOfficialImage ? (
          <>
            <img
              src={logoSrc}
              alt=""
              width={dims.px}
              height={dims.px}
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              draggable={false}
              onError={() => setFailedSrc(logoSrc!)}
              className={`h-full w-full object-cover ${isDarkLogoMark ? 'dark:brightness-115 dark:contrast-110' : ''}`}
            />
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ${
                isDarkLogoMark
                  ? 'ring-[#15102A]/[0.09] dark:ring-[#34D399]/50'
                  : 'ring-[#15102A]/[0.09] dark:ring-white/[0.16]'
              }`}
            />
          </>
        ) : (
          <>
            {renderBrandSvg(brand, uid)}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ${
                isDarkLogoMark
                  ? 'ring-[#15102A]/[0.06] dark:ring-[#34D399]/50'
                  : 'ring-[#15102A]/[0.06] dark:ring-white/[0.16]'
              }`}
            />
          </>
        )}
      </span>
    );
  }

  const colorMeta = CATEGORY_COLOR_META[color] ?? CATEGORY_COLOR_META.teal;
  const fallbackLabel = (institution || name || '').trim();
  const showMonogram = Boolean(
    fallbackLabel &&
      accountType !== 'cash' &&
      !/^(cash|wallet|checking|savings|bank|credit card)$/i.test(fallbackLabel)
  );
  if (showMonogram) {
    const monoTextClass =
      size === 'xs' ? 'text-[9px]' : size === 'sm' ? 'text-[11px]' : 'text-xs';
    return (
      <span
        className={`icon-squircle inline-flex shrink-0 items-center justify-center font-bold uppercase tracking-tight select-none ring-1 ring-inset ring-[#15102A]/[0.06] dark:ring-white/[0.1] ${dims.box} ${monoTextClass} ${colorMeta.bg} ${colorMeta.text} ${className}`}
      >
        {getInitials(fallbackLabel)}
      </span>
    );
  }

  const FallbackIcon =
    isCreditCard || accountType === 'stored_value'
      ? CreditCard
      : accountType === 'bank'
      ? Landmark
      : accountType === 'ewallet'
        ? Smartphone
        : accountType === 'cash'
          ? Banknote
          : accountType === 'crypto'
            ? Coins
            : accountType === 'stocks'
              ? TrendingUp
              : Wallet;

  return (
    <span
      className={`icon-squircle inline-flex shrink-0 items-center justify-center ${dims.box} ${colorMeta.bg} ${colorMeta.text} ${className}`}
    >
      <FallbackIcon className={dims.icon} />
    </span>
  );
};
