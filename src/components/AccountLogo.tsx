import React, {useEffect, useRef, useState} from 'react';
import {Banknote, Coins, CreditCard, Landmark, Smartphone, TrendingUp, Wallet} from './icons';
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

const MAX_BRAND_CACHE_SIZE = 500;
const brandResolutionCache = new Map<string, AccountBrandId | null>();

function computeAccountBrand(input: {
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

export function resolveAccountBrand(input: {
  name?: string;
  institution?: string;
  preset?: string;
  accountType?: AccountType;
}): AccountBrandId | null {
  const cacheKey = `${input.name ?? ''}\0${input.institution ?? ''}\0${input.preset ?? ''}\0${input.accountType ?? ''}`;
  const cached = brandResolutionCache.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }

  const resolved = computeAccountBrand(input);
  if (brandResolutionCache.size >= MAX_BRAND_CACHE_SIZE) {
    const oldestKey = brandResolutionCache.keys().next().value;
    if (oldestKey !== undefined) {
      brandResolutionCache.delete(oldestKey);
    }
  }
  brandResolutionCache.set(cacheKey, resolved);
  return resolved;
}

export function getBrandLabel(brandId: AccountBrandId | null): string | null {
  if (!brandId) return null;
  if (brandId === 'cash') return 'Physical Cash';
  return BRAND_MATCHERS.find((b) => b.id === brandId)?.label ?? null;
}

export interface BrandBadgeSpec {
  bg: string;
  fg: string;
  text: string;
  accent?: string;
}

const BRAND_BADGE_SPECS: Partial<Record<AccountBrandId, BrandBadgeSpec>> = {
  // PH Digital & Traditional Banks
  gotyme: {bg: '#00D4E6', fg: '#0A1922', text: 'GT'},
  maribank: {bg: '#E85328', fg: '#FFFFFF', text: 'Mari'},
  seabank: {bg: '#E85328', fg: '#FFFFFF', text: 'Mari'},
  gcash: {bg: '#007DFE', fg: '#FFFFFF', text: 'G'},
  maya: {bg: '#0E141B', fg: '#34D399', text: 'maya'},
  bpi: {bg: '#B11116', fg: '#FFFFFF', text: 'BPI'},
  bdo: {bg: '#0038A8', fg: '#FFCB05', text: 'BDO'},
  unionbank: {bg: '#FF6B00', fg: '#FFFFFF', text: 'UB'},
  metrobank: {bg: '#0055A5', fg: '#FFFFFF', text: 'MB'},
  rcbc: {bg: '#0056A3', fg: '#FFFFFF', text: 'RCBC'},
  securitybank: {bg: '#0057A8', fg: '#FFFFFF', text: 'SB'},
  landbank: {bg: '#0F7B3F', fg: '#FFFFFF', text: 'LBP'},
  pnb: {bg: '#003E7E', fg: '#FFFFFF', text: 'PNB'},
  chinabank: {bg: '#B31924', fg: '#FFFFFF', text: 'CBC'},
  eastwest: {bg: '#5B2D86', fg: '#FFFFFF', text: 'EW'},
  psbank: {bg: '#004B8D', fg: '#FFFFFF', text: 'PSB'},
  cimb: {bg: '#EC1C24', fg: '#FFFFFF', text: 'CIMB'},
  tonik: {bg: '#6C3CE9', fg: '#FFFFFF', text: 'TNK'},
  ownbank: {bg: '#166534', fg: '#FFFFFF', text: 'OWN'},
  komo: {bg: '#102A68', fg: '#FFFFFF', text: 'KM'},
  diskartech: {bg: '#0052A5', fg: '#FFFFFF', text: 'DT'},
  unobank: {bg: '#4C1D95', fg: '#FFFFFF', text: 'UNO'},
  netbank: {bg: '#1E3A8A', fg: '#FFFFFF', text: 'NB'},
  shopeepay: {bg: '#EE4D2D', fg: '#FFFFFF', text: 'SP'},
  grabpay: {bg: '#00B14F', fg: '#FFFFFF', text: 'Grab'},
  wise: {bg: '#9FE870', fg: '#163300', text: 'Wise'},
  paypal: {bg: '#003087', fg: '#FFFFFF', text: 'PP'},
  revolut: {bg: '#141518', fg: '#FFFFFF', text: 'R'},
  ibkr: {bg: '#B91C1C', fg: '#FFFFFF', text: 'IBKR'},
  gotrade: {bg: '#0F172A', fg: '#34D399', text: 'GT'},
  dragonfi: {bg: '#991B1B', fg: '#FFFFFF', text: 'DFi'},
  col: {bg: '#0F5132', fg: '#FFFFFF', text: 'COL'},
  binance: {bg: '#1E2026', fg: '#F3BA2F', text: 'BNB'},
  coinbase: {bg: '#0052FF', fg: '#FFFFFF', text: 'CB'},
  coinsph: {bg: '#0052FF', fg: '#FFFFFF', text: 'C.ph'},
  pagibig: {bg: '#0038A8', fg: '#FFFFFF', text: 'MP2', accent: '#FACC15'},
  atome: {bg: '#DDF247', fg: '#111827', text: 'A'},
  billease: {bg: '#1D4ED8', fg: '#FFFFFF', text: 'BE'},
  tala: {bg: '#0F766E', fg: '#FFFFFF', text: 'Tala'},
  homecredit: {bg: '#E11D48', fg: '#FFFFFF', text: 'HC'},
  juanhand: {bg: '#2563EB', fg: '#FFFFFF', text: 'JH'},
  lazada: {bg: '#0F146D', fg: '#FFFFFF', text: 'LAZ'},
  beep: {bg: '#0038A8', fg: '#FFFFFF', text: 'beep'},
  autosweep: {bg: '#047857', fg: '#FFFFFF', text: 'AS'},
  easytrip: {bg: '#1D4ED8', fg: '#FFFFFF', text: 'ET'},
  filipay: {bg: '#0F766E', fg: '#FFFFFF', text: 'FP'},
  // PH Insurers & HMOs
  sunlife: {bg: '#FFCB05', fg: '#003946', text: 'SUN'},
  prulife: {bg: '#ED1B2E', fg: '#FFFFFF', text: 'PRU'},
  fwd: {bg: '#E87722', fg: '#FFFFFF', text: 'FWD'},
  allianz: {bg: '#003781', fg: '#FFFFFF', text: 'ALZ'},
  axa: {bg: '#00008F', fg: '#FFFFFF', text: 'AXA', accent: '#FF1721'},
  insularlife: {bg: '#004B87', fg: '#FFFFFF', text: 'InL'},
  bdolife: {bg: '#0038A8', fg: '#FFCB05', text: 'BDO'},
  bpiaia: {bg: '#B11116', fg: '#FFFFFF', text: 'AIA', accent: '#FCD116'},
  manulife: {bg: '#00A758', fg: '#FFFFFF', text: 'ML'},
  aia: {bg: '#D31145', fg: '#FFFFFF', text: 'AIA'},
  singlife: {bg: '#E60028', fg: '#FFFFFF', text: 'SL'},
  cocolife: {bg: '#0056A3', fg: '#FFFFFF', text: 'CL'},
  maxicare: {bg: '#0055A5', fg: '#FFFFFF', text: 'MX', accent: '#7AC143'},
  intellicare: {bg: '#0066B3', fg: '#FFFFFF', text: 'IC'},
  medicard: {bg: '#0072CE', fg: '#FFFFFF', text: 'MC'},
  icare: {bg: '#008C95', fg: '#FFFFFF', text: 'iC'},
  philcare: {bg: '#00A651', fg: '#FFFFFF', text: 'PC'},
  pacificcross: {bg: '#004A8F', fg: '#FFFFFF', text: 'PX'},
  pioneer: {bg: '#0B3D91', fg: '#FFFFFF', text: 'PI'},
  pga: {bg: '#1B365D', fg: '#FACC15', text: 'PGA'},
  malayan: {bg: '#003087', fg: '#FFFFFF', text: 'MLY'},
  standardinsurance: {bg: '#004F9F', fg: '#FFFFFF', text: 'SI'},
  stronghold: {bg: '#1E3A8A', fg: '#FDE047', text: 'SH'},
  bpims: {bg: '#A6192E', fg: '#FFFFFF', text: 'MS'},
  // Additional PH & Regional Institutions
  uniondigital: {bg: '#EA580C', fg: '#FFFFFF', text: 'UD'},
  ofbank: {bg: '#0D7A43', fg: '#FFFFFF', text: 'OFB'},
  salmon: {bg: '#F45D48', fg: '#FFFFFF', text: 'SLM'},
  banko: {bg: '#B91C1C', fg: '#FFFFFF', text: 'BK'},
  aub: {bg: '#B42318', fg: '#FFFFFF', text: 'AUB'},
  bankcom: {bg: '#991B1B', fg: '#FFFFFF', text: 'BC'},
  pbcom: {bg: '#1D4ED8', fg: '#FFFFFF', text: 'PB'},
  maybank: {bg: '#FFC800', fg: '#111827', text: 'MB'},
  hsbc: {bg: '#DB0011', fg: '#FFFFFF', text: 'HSBC'},
  sterling: {bg: '#1E3A8A', fg: '#FFFFFF', text: 'SBA'},
  palawanpay: {bg: '#047857', fg: '#FFFFFF', text: 'PP'},
  payoneer: {bg: '#FF4800', fg: '#FFFFFF', text: 'PY'},
  sbfinance: {bg: '#0055A5', fg: '#FFFFFF', text: 'SBF'},
  cashalo: {bg: '#0D9488', fg: '#FFFFFF', text: 'CSH'},
  revicredit: {bg: '#C8102E', fg: '#FFFFFF', text: 'RV'},
  oona: {bg: '#E11D48', fg: '#FFFFFF', text: 'oo'},
  avega: {bg: '#0284C7', fg: '#FFFFFF', text: 'AVG'},
  etiqa: {bg: '#F5B800', fg: '#111827', text: 'ETQ'},
  philhealth: {bg: '#15803D', fg: '#FFFFFF', text: 'PH'},
  sss: {bg: '#004E98', fg: '#FFFFFF', text: 'SSS'},
  firstmetrosec: {bg: '#004C97', fg: '#FFFFFF', text: 'FMS'},
  aaaequities: {bg: '#0F2540', fg: '#FFFFFF', text: 'AAA'},
  invesko: {bg: '#5B4CE2', fg: '#FFFFFF', text: 'IV'},
  atram: {bg: '#1E3A5F', fg: '#FFFFFF', text: 'AT'},
  seedbox: {bg: '#15803D', fg: '#FFFFFF', text: 'SB'},
  pdax: {bg: '#10243E', fg: '#38BDF8', text: 'PDX'},
  bybit: {bg: '#17181E', fg: '#F7A600', text: 'BY'},
  okx: {bg: '#111111', fg: '#FFFFFF', text: 'OKX'},
  bingx: {bg: '#1D5BFF', fg: '#FFFFFF', text: 'BX'},
  hyperliquid: {bg: '#0D2622', fg: '#7CEAD4', text: 'HL'},
  metamask: {bg: '#F6851B', fg: '#FFFFFF', text: 'MM'},
  ledger: {bg: '#171717', fg: '#FFFFFF', text: 'LDG'},
  // International Fintech, Banks, Brokers & Crypto
  airwallex: {bg: '#1A1D21', fg: '#FFFFFF', text: 'AWX', accent: '#612FFF'},
  deel: {bg: '#15357A', fg: '#FFFFFF', text: 'deel'},
  mercury: {bg: '#16161D', fg: '#FFFFFF', text: 'MC'},
  stripe: {bg: '#635BFF', fg: '#FFFFFF', text: 'S'},
  remitly: {bg: '#1E2D5F', fg: '#FFFFFF', text: 'RM'},
  worldremit: {bg: '#4C1D95', fg: '#FFFFFF', text: 'WR'},
  westernunion: {bg: '#FFDD00', fg: '#111111', text: 'WU'},
  cashapp: {bg: '#00D632', fg: '#FFFFFF', text: '$'},
  venmo: {bg: '#008CFF', fg: '#FFFFFF', text: 'V'},
  alipay: {bg: '#1677FF', fg: '#FFFFFF', text: '支'},
  wechatpay: {bg: '#07C160', fg: '#FFFFFF', text: 'WX'},
  chase: {bg: '#117ACA', fg: '#FFFFFF', text: 'CH'},
  bofa: {bg: '#E31837', fg: '#FFFFFF', text: 'BofA'},
  wellsfargo: {bg: '#D71E28', fg: '#FFCD41', text: 'WF'},
  capitalone: {bg: '#004879', fg: '#FFFFFF', text: 'C1'},
  amex: {bg: '#006FCF', fg: '#FFFFFF', text: 'AMEX'},
  citibank: {bg: '#003B70', fg: '#FFFFFF', text: 'citi'},
  scb: {bg: '#0F5499', fg: '#FFFFFF', text: 'SC'},
  barclays: {bg: '#00AEEF', fg: '#FFFFFF', text: 'BC'},
  monzo: {bg: '#FF4F40', fg: '#FFFFFF', text: 'M'},
  starling: {bg: '#6935D3', fg: '#FFFFFF', text: 'ST'},
  n26: {bg: '#36A18B', fg: '#FFFFFF', text: 'N26'},
  dbs: {bg: '#E31837', fg: '#FFFFFF', text: 'DBS'},
  ocbc: {bg: '#ED1C24', fg: '#FFFFFF', text: 'OCBC'},
  uob: {bg: '#0033A0', fg: '#FFFFFF', text: 'UOB'},
  mufg: {bg: '#E60012', fg: '#FFFFFF', text: 'MUFG'},
  commbank: {bg: '#FFCC00', fg: '#111111', text: 'CBA'},
  schwab: {bg: '#00A0DF', fg: '#FFFFFF', text: 'CS'},
  fidelity: {bg: '#4B8B3B', fg: '#FFFFFF', text: 'FID'},
  vanguard: {bg: '#96151D', fg: '#FFFFFF', text: 'VG'},
  robinhood: {bg: '#00C805', fg: '#111827', text: 'RH'},
  etoro: {bg: '#13C636', fg: '#FFFFFF', text: 'eT'},
  trading212: {bg: '#00A7E1', fg: '#FFFFFF', text: '212'},
  webull: {bg: '#0E5FE6', fg: '#FFFFFF', text: 'WB'},
  moomoo: {bg: '#FF6900', fg: '#FFFFFF', text: 'MM'},
  tigerbrokers: {bg: '#FFD100', fg: '#111827', text: 'TB'},
  kraken: {bg: '#5741D9', fg: '#FFFFFF', text: 'KR'},
  bitget: {bg: '#00C8D7', fg: '#091A22', text: 'BG'},
  cryptocom: {bg: '#002D74', fg: '#FFFFFF', text: 'CDC'},
  phantom: {bg: '#AB9FF2', fg: '#1D1836', text: 'PH'},
  trezor: {bg: '#0F6148', fg: '#FFFFFF', text: 'TRZ'},
  suica: {bg: '#16A34A', fg: '#FFFFFF', text: 'IC'},
  ezlink: {bg: '#7C3AED', fg: '#FFFFFF', text: 'EZ'},
};

export function getBrandBadgeSpec(brand: AccountBrandId): BrandBadgeSpec {
  return (
    BRAND_BADGE_SPECS[brand] ?? {
      bg: '#5343C0',
      fg: '#FFFFFF',
      text: brand.slice(0, 2).toUpperCase(),
    }
  );
}

export interface AccountLogoProps {
  name?: string;
  institution?: string;
  preset?: string;
  accountType?: AccountType;
  isCreditCard?: boolean;
  color?: CategoryColor;
  size?: 'micro' | 'xs' | 'sm' | 'md' | 'lg';
  /** Optional explicit local logo path override (e.g. `/logos/bpi.png`); falls back cleanly on error. */
  logoSrc?: string;
  /** Image loading strategy; defaults to `'lazy'` so below-the-fold rows avoid eager decoding. */
  loading?: 'lazy' | 'eager';
  className?: string;
}

const SIZE_MAP: Record<NonNullable<AccountLogoProps['size']>, {box: string; icon: string; px: number}> = {
  micro: {box: 'h-4 w-4 rounded-[4px]', icon: 'h-2.5 w-2.5', px: 16},
  xs: {box: 'h-5 w-5 rounded-md', icon: 'h-3 w-3', px: 20},
  sm: {box: 'h-9 w-9 rounded-xl', icon: 'h-4 w-4', px: 36},
  md: {box: 'h-10 w-10 rounded-xl', icon: 'h-4.5 w-4.5', px: 40},
  lg: {box: 'h-11 w-11 rounded-2xl', icon: 'h-5 w-5', px: 44},
};

function getBadgeTextSizeClass(
  size: NonNullable<AccountLogoProps['size']>,
  textLength: number
): string {
  if (size === 'micro') {
    return textLength >= 4 ? 'text-[5.5px]' : textLength === 3 ? 'text-[6px]' : 'text-[7px]';
  }
  if (size === 'xs') {
    return textLength >= 4 ? 'text-[6.5px]' : textLength === 3 ? 'text-[7.5px]' : 'text-[8.5px]';
  }
  if (size === 'sm') {
    return textLength >= 4 ? 'text-[9px]' : textLength === 3 ? 'text-[10.5px]' : 'text-[12px]';
  }
  return textLength >= 4 ? 'text-[10px]' : textLength === 3 ? 'text-[11.5px]' : 'text-[13px]';
}

export const ALL_BRAND_LOGO_URLS: readonly string[] = Array.from(
  new Set(Object.values(BRAND_LOGO_FILES).filter((v): v is string => Boolean(v)))
);

export const AccountLogo = React.memo(function AccountLogo({
  name,
  institution,
  preset,
  accountType,
  isCreditCard = false,
  color = 'teal',
  size = 'lg',
  logoSrc: explicitLogoSrc,
  loading = 'lazy',
  className = '',
}: AccountLogoProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const retryTimerRef = useRef<number | null>(null);
  const brand = resolveAccountBrand({name, institution, preset, accountType});
  const dims = SIZE_MAP[size];
  const colorMeta = CATEGORY_COLOR_META[color] ?? CATEGORY_COLOR_META.teal;
  const resolvedLogoSrc = explicitLogoSrc || (brand ? BRAND_LOGO_FILES[brand] : undefined);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [brand, resolvedLogoSrc]);

  // Physical cash always uses a clean monochrome Banknote icon inside a softly tinted squircle
  if (brand === 'cash') {
    return (
      <span
        data-account-logo-kind="cash"
        className={`icon-squircle inline-flex shrink-0 items-center justify-center ring-1 ring-inset ring-black/5 dark:ring-white/10 ${dims.box} ${colorMeta.bg} ${colorMeta.text} ${className}`}
      >
        <Banknote className={dims.icon} />
      </span>
    );
  }

  const showOfficialImage = Boolean(resolvedLogoSrc && failedSrc !== resolvedLogoSrc);

  if (showOfficialImage && resolvedLogoSrc) {
    const isDarkLogoMark = brand === 'maya';
    const imgKey = `${resolvedLogoSrc}:${retryCount}`;
    return (
      <span
        data-account-logo-kind="image"
        className={`icon-squircle relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none ${
          isDarkLogoMark ? 'dark:bg-[#1E2530]' : ''
        } ${dims.box} ${className}`}
      >
        <img
          key={imgKey}
          src={resolvedLogoSrc}
          alt=""
          width={dims.px}
          height={dims.px}
          aria-hidden="true"
          loading={loading}
          decoding="async"
          draggable={false}
          onError={() => {
            if (retryCount < 1) {
              if (retryTimerRef.current !== null) {
                window.clearTimeout(retryTimerRef.current);
              }
              retryTimerRef.current = window.setTimeout(() => {
                retryTimerRef.current = null;
                setRetryCount((c) => c + 1);
              }, 250);
            } else {
              setFailedSrc(resolvedLogoSrc);
            }
          }}
          className={`h-full w-full object-cover ${isDarkLogoMark ? 'dark:brightness-115 dark:contrast-110' : ''}`}
        />
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ${
            isDarkLogoMark
              ? 'ring-black/5 dark:ring-[#34D399]/40'
              : 'ring-black/5 dark:ring-white/10'
          }`}
        />
      </span>
    );
  }

  if (brand) {
    const spec = getBrandBadgeSpec(brand);
    const textSizeClass = getBadgeTextSizeClass(size, spec.text.length);
    return (
      <span
        data-account-logo-kind="badge"
        data-account-brand={brand}
        style={{backgroundColor: spec.bg, color: spec.fg}}
        className={`icon-squircle relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none font-display font-semibold tracking-[-0.02em] leading-none ring-1 ring-inset ring-black/5 dark:ring-white/10 ${dims.box} ${textSizeClass} ${className}`}
      >
        <span className="relative z-10 px-0.5">{spec.text}</span>
        {spec.accent && (
          <span
            aria-hidden="true"
            style={{backgroundColor: spec.accent}}
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[12%] opacity-90"
          />
        )}
      </span>
    );
  }

  // Generic / unmapped accounts: clean monochrome icon inside a calm tinted squircle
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
      data-account-logo-kind="generic"
      className={`icon-squircle inline-flex shrink-0 items-center justify-center ring-1 ring-inset ring-black/5 dark:ring-white/10 ${dims.box} ${colorMeta.bg} ${colorMeta.text} ${className}`}
    >
      <FallbackIcon className={dims.icon} />
    </span>
  );
});
