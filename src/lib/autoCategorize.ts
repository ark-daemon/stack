import type {BudgetCategory, Transaction, TransactionType} from '../types/finance';
import {termMatchesText, type CategoryBucketKey} from './merchantCatalog';

export type CategoryMatchSource = 'history' | 'direct' | 'keyword' | 'fallback';

export interface CategorySuggestionResult {
  category: BudgetCategory;
  source: CategoryMatchSource;
  matchedTerm?: string;
}

interface BucketCategoryMapping {
  hints: string[];
  label: string;
}

/**
 * Maps each semantic bucket to an ordered fallback list of category name substrings,
 * resolving cleanly against Stakd's 2-level STARTER_CATEGORIES as well as custom/sample categories.
 */
export const BUCKET_CATEGORY_MAP: Record<CategoryBucketKey, BucketCategoryMapping> = {
  dining: {hints: ['dining', 'eat', 'restaurant', 'food', 'snack'], label: 'Dining'},
  snacks: {hints: ['snack', 'coffee', 'dining', 'food'], label: 'Snacks'},
  coffee: {hints: ['coffee', 'drink', 'snack', 'dining', 'food'], label: 'Coffee'},
  delivery: {hints: ['delivery', 'dining', 'food'], label: 'Delivery'},
  groceries: {hints: ['grocer', 'market', 'food'], label: 'Groceries'},
  commute: {hints: ['commute', 'transit', 'transport'], label: 'Commute'},
  rides: {hints: ['rides', 'ride', 'transport', 'commute'], label: 'Rides'},
  fuel: {hints: ['fuel', 'gas', 'transport', 'car'], label: 'Fuel'},
  tolls: {hints: ['tolls', 'park', 'transport', 'car'], label: 'Tolls & Park'},
  car_care: {hints: ['car care', 'car', 'vehicle', 'transport', 'upkeep'], label: 'Car Care'},
  rent: {hints: ['rent', 'housing', 'condo', 'home', 'bill'], label: 'Rent'},
  electric: {hints: ['electric', 'utilit', 'bill', 'housing', 'home'], label: 'Electric'},
  water: {hints: ['water', 'utilit', 'bill', 'housing', 'home'], label: 'Water'},
  internet: {hints: ['internet', 'wifi', 'utilit', 'bill', 'housing', 'home'], label: 'Internet'},
  mobile: {hints: ['mobile', 'telco', 'load', 'utilit', 'bill', 'housing'], label: 'Mobile'},
  upkeep: {hints: ['upkeep', 'home', 'housing', 'bill', 'self-care'], label: 'Upkeep'},
  home_goods: {hints: ['home goods', 'home', 'shop', 'upkeep', 'housing'], label: 'Home Goods'},
  online_shopping: {hints: ['online', 'shop', 'lifestyle'], label: 'Online'},
  clothes: {hints: ['clothes', 'apparel', 'shop', 'online', 'lifestyle'], label: 'Clothes'},
  tech: {hints: ['tech', 'gadget', 'shop', 'online', 'apps'], label: 'Tech'},
  streaming: {hints: ['streaming', 'sub', 'digital', 'apps', 'events', 'shop'], label: 'Streaming'},
  cloud_ai: {hints: ['cloud', 'apps', 'sub', 'digital', 'work', 'streaming'], label: 'Cloud & AI'},
  games: {hints: ['games', 'game', 'fun', 'hobbies', 'apps', 'digital'], label: 'Games'},
  apps: {hints: ['apps', 'cloud', 'streaming', 'digital', 'sub'], label: 'Apps'},
  meds: {hints: ['med', 'pharmacy', 'health', 'wellness'], label: 'Meds'},
  doctor: {hints: ['doctor', 'medical', 'health', 'wellness'], label: 'Doctor'},
  fitness: {hints: ['fitness', 'gym', 'health', 'wellness'], label: 'Fitness'},
  self_care: {hints: ['self-care', 'self care', 'care', 'health', 'wellness', 'shop'], label: 'Self-Care'},
  pets: {hints: ['pet', 'health', 'care', 'other'], label: 'Pets'},
  events: {hints: ['events', 'hangouts', 'fun', 'dates', 'shop'], label: 'Events'},
  hangouts: {hints: ['hangouts', 'events', 'dates', 'fun', 'dining'], label: 'Hangouts'},
  dates: {hints: ['dates', 'hangouts', 'gifts', 'shop'], label: 'Dates'},
  travel: {hints: ['travel', 'trip', 'getaway', 'vacation'], label: 'Travel'},
  books: {hints: ['books', 'courses', 'tuition', 'growth', 'shop'], label: 'Books'},
  courses: {hints: ['courses', 'tuition', 'books', 'growth'], label: 'Courses'},
  tuition: {hints: ['tuition', 'courses', 'books', 'growth'], label: 'Tuition'},
  work_tools: {hints: ['work', 'cloud', 'growth', 'office'], label: 'Work Tools'},
  gifts: {hints: ['gifts', 'gift', 'care', 'family', 'shop'], label: 'Gifts'},
  family: {hints: ['family', 'care', 'gifts', 'home'], label: 'Family'},
  donations: {hints: ['donations', 'charity', 'gifts', 'care'], label: 'Donations'},
  bank_fees: {hints: ['bank fees', 'fee', 'finance', 'misc'], label: 'Bank Fees'},
  insurance: {hints: ['insurance', 'health', 'finance', 'car care'], label: 'Insurance'},
  taxes: {hints: ['taxes', 'tax', 'finance', 'bill'], label: 'Taxes'},
  debt: {hints: ['debt', 'loan', 'finance', 'payback'], label: 'Debt'},
  income_salary: {hints: ['salary', 'payroll', 'income'], label: 'Salary'},
  income_hustle: {hints: ['side hustle', 'hustle', 'freelance', 'business', 'salary'], label: 'Side Hustle'},
  income_bonus: {hints: ['bonus', 'salary', 'other income'], label: 'Bonus'},
  income_interest: {hints: ['interest', 'dividend', 'cashback', 'other income'], label: 'Interest'},
  income_cashback: {hints: ['cashback', 'rebate', 'payback', 'other income'], label: 'Cashback'},
  income_payback: {hints: ['payback', 'refund', 'other income'], label: 'Payback'},
  income_business: {hints: ['business', 'side hustle', 'other income'], label: 'Business'},
};

interface DictionaryGroup {
  bucket: CategoryBucketKey;
  txType?: 'expense' | 'income';
  terms: string[];
}

/**
 * Deep 500+ term Philippine & everyday auto-category dictionary across all spending and income domains.
 */
const AUTO_CATEGORY_GROUPS: DictionaryGroup[] = [
  // 1. Food: Fast Food & Casual Dining
  {
    bucket: 'dining',
    terms: [
      'jollibee', 'mcdo', 'mcdonalds', "mcdonald's", 'kfc', 'chowking', 'mang inasal',
      'greenwich', "shakey's", 'shakeys', 'pizza hut', "domino's", 'dominos', 'yellow cab',
      's&r pizza', "angel's pizza", 'angels pizza', 'burger king', "wendy's", 'wendys',
      'army navy', 'popeyes', 'bonchon', "frankie's", 'frankies', '24 chicken',
      'kanto freestyle', 'kanto', "jus & jerry's", 'jus and jerrys', "andok's", 'andoks',
      'baliwag', 'chooks-to-go', 'chooks', 'kenny rogers', "max's", 'maxs', 'aristocrat',
      'classic savory', 'pancake house', "gerry's grill", 'gerrys', "giligan's", 'giligans',
      'manam', 'mesa', 'kuya j', 'cabalen', 'vikings', 'samgyupsalamat', 'romantic baboy',
      'premier samgyupsal', 'yoshinoya', 'tokyo tokyo', 'marugame udon', 'marugame',
      'ramen nagi', 'mendokoro', 'yushoken', 'ippudo', 'botejyu', 'pepper lunch',
      'panda express', 'din tai fung', 'tim ho wan', 'north park', 'luk yuen', 'wai ying',
      "david's tea house", 'hawker chan', 'nanyang', 'subway', "chili's", 'tgi fridays',
      'texas roadhouse', "denny's", "conti's", 'contis', 'mary grace', 'wildflour', 'cibo',
      "italianni's", "blake's", 'wingstop', "zark's", 'zarks', '8cuts', 'brothers burger',
      "angel's burger", 'minute burger', 'burger machine', 'tropical hut', 'reyes barbecue',
      'sizzling plate', 'sisig hooray', 'paotsin', 'hen lin', 'master siomai', 'siomai house',
      'siomai king', 'turks', 'khaleb', 'shawarma shack', "razon's", 'razons',
      // Filipino Dishes, Carinderia & Everyday Meals
      'silog', 'tapsilog', 'tosilog', 'longsilog', 'bangsilog', 'cornsilog', 'hotsilog',
      'spamsilog', 'chicksilog', 'sisig', 'pares', 'mami', 'goto', 'lugaw', 'arroz caldo',
      "tokwa't baboy", 'bulalo', 'sinigang', 'adobo', 'kare-kare', 'lechon', 'lechon kawali',
      'crispy pata', 'dinuguan', 'bicol express', 'laing', 'pinakbet', 'chop suey', 'tinola',
      'nilaga', 'mechado', 'afritada', 'caldereta', 'menudo', 'palabok', 'pancit', 'canton',
      'bihon', 'sotanghon', 'lomi', 'batchoy', 'inasal', 'ihaw', 'inihaw', 'liempo', 'isaw',
      'betamax', 'adidas', 'bbq', 'barbecue', 'calamares', 'proben', 'bopis', 'champorado',
      'sopas', 'siopao', 'siomai', 'lumpia', 'lumpiang shanghai', 'empanada', 'shawarma',
      'karinderya', 'carinderia', 'turo-turo', 'ulam', 'kanin', 'extra rice', 'sabaw', 'baon',
      'canteen', 'cafeteria', 'food court', 'buffet', 'samgyup', 'unli wings', 'hotpot',
      'shabu-shabu', 'ramen', 'sushi', 'dimsum', 'pasta', 'pizza', 'burger', 'fried chicken',
      'glazed chicken', 'salted egg chicken', 'steak', 'wings', 'tacos', 'burrito', 'kebab',
      'biryani', 'curry', 'salad', 'sandwich', 'breakfast', 'almusal', 'brunch', 'lunch',
      'tanghalian', 'dinner', 'hapunan', 'eat out', 'kain', 'foodtrip', 'pho',
    ],
  },

  // 2. Food: Street Food, Bakeries, Desserts & Snacks
  {
    bucket: 'snacks',
    terms: [
      'potato corner', "auntie anne's", 'cinnabon', 'j.co', 'jco', 'krispy kreme',
      'mister donut', 'pan de manila', 'goldilocks', 'red ribbon', "julie's bakeshop", 'julies',
      'breadtalk', 'kumori', 'tous les jours', 'cara mia', 'dairy queen', 'dq',
      'baskin-robbins', 'llaollao', 'blk 513', 'mixue',
      'tokneneng', 'kwek-kwek', 'kwekkwek', 'kwek', 'fishball', 'squidball', 'kikiam',
      'balut', 'penoy', 'taho', 'turon', 'banana cue', 'kamote cue', 'maruya', 'carioca',
      'biko', 'kutsinta', 'puto', 'bibingka', 'puto bumbong', 'sapin-sapin', 'maja blanca',
      'halo-halo', 'mais con yelo', 'pandesal', 'ensaymada', 'spanish bread', 'pan de coco',
      'monay', 'merienda', 'meryenda', 'midnight snack', 'snacks', 'snack', 'chichirya',
      'junk food', 'chips', 'biscuits', 'cookies', 'cake', 'pastry', 'bakery', 'dessert',
      'ice cream', 'gelato', 'froyo', 'donut', 'bread', 'popcorn',
    ],
  },

  // 3. Food: Delivery
  {
    bucket: 'delivery',
    terms: [
      'grabfood', 'grab food', 'foodpanda', 'pick.a.roo', 'deliveroo', 'delivery fee',
      'food delivery',
    ],
  },

  // 4. Food: Coffee, Tea & Drinks
  {
    bucket: 'coffee',
    terms: [
      'starbucks', 'sb', 'sbux', 'pickup coffee', 'pickup', 'zus coffee', 'zus',
      "bo's coffee", 'bos coffee', "bo's", 'coffee bean', 'cbtl', 'tim hortons',
      "seattle's best", 'highlands coffee', 'highlands', 'but first coffee', 'mccafe',
      'harlan + holden', 'arabica', 'yardstick', "toby's estate", 'figaro', 'ucc',
      'tom n toms', 'dunkin', "dunkin'", 'coco', 'gong cha', 'tiger sugar', 'macao imperial',
      'happy lemon', 'chatime', 'dakasi', 'serenitea', 'yi fang', 'chagee', 'sunnies cafe',
      'kape', 'coffee', 'iced coffee', 'spanish latte', 'latte', 'americano', 'espresso',
      'cappuccino', 'matcha', 'hojicha', 'milk tea', 'milktea', 'bubble tea', 'boba',
      'fruit tea', 'smoothie', 'shake', 'mango shake', 'buko juice', 'gulaman',
      "sago't gulaman", 'calamansi', 'lemonade', 'softdrinks', 'soda', 'coke', 'sprite',
      'royal', 'sting', 'cobra', 'red bull', 'monster', 'energy drink', 'pocari', 'gatorade',
      'yakult', 'bottled water', 'mineral water', 'water refill', 'drinking water',
    ],
  },

  // 5. Groceries, Wet Market & Convenience
  {
    bucket: 'groceries',
    terms: [
      'sm supermarket', 'sm hypermarket', 'sm groceries', 'south groceries', 'savemore',
      'robinsons supermarket', 'robinsons', 'puregold', 'waltermart', 'landmark', "rustan's",
      'the marketplace', 'shopwise', 'metro supermarket', 'south supermarket', 'hi-top',
      's&r', 'snr', 'landers', 'allday', 'dali', 'o!save', 'osave', 'alfamart',
      '7-eleven', '711', 'lawson', "uncle john's", 'uncle johns', 'ministop', 'familymart',
      'shell select', 'petron treats', 'palengke', 'talipapa', 'wet market', 'sari-sari',
      'tindahan', 'grocery', 'groceries', 'gulay', 'prutas', 'karne', 'baboy', 'manok',
      'isda', 'bigas', 'rice', 'itlog', 'eggs', 'gatas', 'milk', 'mantika', 'cooking oil',
      'toyo', 'suka', 'patis', 'asin', 'asukal', 'frozen goods', 'canned goods', 'delata',
      'instant noodles', 'pancit canton', 'condiments', 'pantry restock', 'meat shop',
      'monterey', 'fresh options',
    ],
  },

  // 6. Transport: Public Commute
  {
    bucket: 'commute',
    terms: [
      'jeep', 'jeepney', 'e-jeep', 'modern jeep', 'trike', 'tricycle', 'e-trike', 'pedicab',
      'habal', 'bus', 'edsa carousel', 'carousel', 'edsa', 'p2p', 'uv express', 'uv', 'fx',
      'van', 'mrt', 'mrt-3', 'lrt', 'lrt-1', 'lrt-2', 'pnr', 'train', 'tren', 'beep',
      'beep card', 'beep load', 'filipay', 'sjt', 'pamasahe', 'fare', 'commute', 'ferry',
      'roro', 'pitx', 'victory liner', 'genesis', 'five star', 'solid north', 'partas',
      'jam liner', 'dltb', 'jac liner', 'alps', 'ceres', 'philtranco',
    ],
  },

  // 7. Transport: Ride-Hailing & Courier
  {
    bucket: 'rides',
    terms: [
      'grab', 'grabcar', 'grabtaxi', 'grabshare', 'angkas', 'move it', 'moveit', 'joyride',
      'indrive', 'taxi', 'cab', 'lalamove', 'transportify', 'grabexpress', 'borzo', 'lbc',
      'j&t', 'flash express', 'spx', 'ninja van', '2go', 'courier', 'padala', 'shipping fee',
    ],
  },

  // 8. Transport: Fuel
  {
    bucket: 'fuel',
    terms: [
      'petron', 'shell', 'caltex', 'unioil', 'cleanfuel', 'seaoil', 'phoenix', 'total',
      'flying v', 'jetti', 'rephil', 'gas', 'gasoline', 'diesel', 'unleaded', 'full tank',
      'pa-gas', 'fuel',
    ],
  },

  // 9. Transport: Tolls & Parking
  {
    bucket: 'tolls',
    terms: [
      'easytrip', 'autosweep', 'rfid', 'rfid load', 'nlex', 'slex', 'skyway', 'calax',
      'cavitex', 'tplex', 'sctex', 'star tollway', 'mcx', 'toll', 'toll fee', 'parking',
      'parking fee', 'valet',
    ],
  },

  // 10. Transport: Car & Moto Care
  {
    bucket: 'car_care',
    terms: [
      'carwash', 'car wash', 'moto wash', 'detailing', 'vulcanize', 'vulcanizing', 'tire',
      'gulong', 'change oil', 'pms', 'tune up', 'casa', 'rapide', 'motech', 'blade',
      'concorde', 'banawe', 'car parts', 'motor parts', 'brake pads', 'battery', 'motolite',
      'wiper', 'tint', 'dashcam', 'lto', 'registration', 'rehistro', 'emission test', 'tpl',
      'license renewal', 'towing',
    ],
  },

  // 11. Bills, Utilities, Telco & Home
  {
    bucket: 'electric',
    terms: ['meralco', 'veco', 'davao light', 'kuryente', 'electricity', 'electric bill'],
  },
  {
    bucket: 'water',
    terms: ['maynilad', 'manila water', 'primewater', 'tubig', 'water bill', 'water'],
  },
  {
    bucket: 'rent',
    terms: [
      'rent', 'renta', 'upa', 'condo rent', 'condo', 'apartment', 'dorm', 'bedspace',
      'boarding house', 'assoc dues', 'association dues', 'assoc', 'dues', 'hoa', 'condo dues',
      'mortgage', 'pag-ibig housing', 'real property tax', 'amilyar',
    ],
  },
  {
    bucket: 'internet',
    terms: [
      'pldt', 'pldt home', 'pldt prepaid fiber', 'converge', 'gfiber', 'sky fiber',
      'skycable', 'cignal', 'starlink', 'wifi', 'internet', 'fiber',
    ],
  },
  {
    bucket: 'mobile',
    terms: [
      'globe', 'smart', 'smart bro', 'tnt', 'dito', 'gomo', 'load', 'pa-load', 'promo',
      'magic data', 'unli data', 'postpaid', 'prepaid', 'sim', 'esim',
    ],
  },
  {
    bucket: 'upkeep',
    terms: [
      'lpg', 'solane', 'gasul', 'fiesta gas', 'prycegas', 'regasco', 'tangke',
      'laundry', 'labada', 'wash dry fold', 'dry clean', 'detergent', 'fabric conditioner',
      'dishwashing', 'tissue', 'paper towel', 'trash bag', 'cleaning supplies', 'pest control',
      'aircon cleaning', 'ac cleaning', 'ac', 'plumber', 'tubero', 'electrician', 'karpintero',
      'handyman', 'repair', 'duplicate key',
    ],
  },
  {
    bucket: 'home_goods',
    terms: [
      'ace hardware', 'true value', 'wilcon', 'cw home depot', 'allhome', 'ikea',
      'mandaue foam', 'uratex', 'daiso', 'miniso', 'japan home', 'mr. diy', 'mr diy',
      'nitori', 'abenson', 'ansons', 'sm appliance', 'western appliances', 'furniture',
      'appliance', 'light bulb', 'extension cord',
    ],
  },

  // 12. Subscriptions, Streaming, Cloud/AI, Gaming & Tech
  {
    bucket: 'streaming',
    terms: [
      'netflix', 'disney+', 'disney plus', 'disney', 'prime video', 'max', 'hbo', 'apple tv+',
      'vivamax', 'viu', 'iqiyi', 'crunchyroll', 'bilibili', 'youtube premium', 'youtube',
      'spotify', 'apple music', 'tidal', 'audible', 'kindle', 'scribd', 'medium', 'substack',
      'patreon', 'twitch',
    ],
  },
  {
    bucket: 'cloud_ai',
    terms: [
      'google one', 'icloud', 'icloud+', 'apple one', 'dropbox', 'onedrive', 'microsoft 365',
      'notion', 'canva', 'adobe', 'figma', 'slack', 'zoom', 'chatgpt', 'openai', 'claude',
      'gemini', 'cursor', 'github', 'github copilot', 'vercel', 'cloudflare', 'supabase',
      'netlify', 'railway', 'aws', 'digitalocean', 'namecheap', 'porkbun', 'godaddy',
      'nordvpn', 'surfshark', '1password', 'bitwarden', 'domain', 'hosting', 'vpn',
    ],
  },
  {
    bucket: 'apps',
    terms: ['google play', 'app store', 'apple'],
  },
  {
    bucket: 'games',
    terms: [
      'steam', 'playstation', 'psn', 'ps plus', 'xbox', 'game pass', 'nintendo eshop', 'riot',
      'valorant', 'vp', 'league of legends', 'epic games', 'battle.net', 'codashop',
      'razer gold', 'unipin', 'mobile legends', 'mlbb', 'dias', 'diamonds', 'genshin',
      'welkin', 'honkai', 'roblox', 'robux', 'discord nitro', 'datablitz', 'gameone',
      'gamextreme', 'itech', 'pixelplay',
    ],
  },
  {
    bucket: 'tech',
    terms: [
      'pc express', 'dynaquest', 'easypc', 'bermor', 'gilmore', 'keyboard', 'mouse',
      'headset', 'controller', 'monitor', 'charger', 'powerbank', 'anker', 'ugreen', 'bavin',
      'romoss', 'power mac', 'beyond the box', 'digital walker', 'samsung', 'xiaomi',
      'phone case', 'tempered glass',
    ],
  },

  // 13. Shopping & Apparel
  {
    bucket: 'online_shopping',
    terms: [
      'shopee', 'lazada', 'tiktok shop', 'tiktok', 'temu', 'amazon', 'carousell',
      'fb marketplace', 'sm store', 'robinsons dept store', 'greenhills', 'divisoria',
      'taytay', 'ukay', 'ukay-ukay', 'thrift',
    ],
  },
  {
    bucket: 'clothes',
    terms: [
      'shein', 'zalora', 'uniqlo', 'h&m', 'zara', 'pull&bear', 'bershka', 'mango',
      'cotton on', 'penshoppe', 'bench', 'oxygen', 'regatta', 'straightforward', 'dbtk',
      'mn+la', 'nike', 'adidas', 'new balance', 'puma', 'converse', 'vans', 'crocs',
      'birkenstock', 'skechers', 'anta', 'world balance', 'decathlon', "toby's sports",
      'sunnies studios', 'owndays', 'eo', 'ideal vision', 'eyeglasses', 'contact lens',
      'shoes', 'sapatos', 'tsinelas', 'damit', 'clothes', 'alteration', 'shoe cleaning',
    ],
  },

  // 14. Health, Pharmacy, Fitness, Personal Care & Pets
  {
    bucket: 'meds',
    terms: [
      'mercury drug', 'mercury', 'watsons', 'southstar drug', 'southstar', 'tgp',
      'rose pharmacy', 'med express', 'pharmacy', 'gamot', 'medicine', 'meds', 'vitamins',
      'supplement', 'biogesic', 'neozep', 'bioflu', 'alaxan', 'antibiotic', 'reseta',
    ],
  },
  {
    bucket: 'doctor',
    terms: [
      "st. luke's", 'makati med', 'medical city', 'asian hospital', 'cardinal santos',
      'hi-precision', 'healthway', 'nowserving', 'checkup', 'consultation', 'lab test',
      'blood test', 'x-ray', 'dentist', 'dental', 'braces', 'derma', 'vaccine', 'clinic',
      'hospital', 'doctor',
    ],
  },
  {
    bucket: 'fitness',
    terms: [
      'gym', 'anytime fitness', 'anytime', "gold's gym", 'fitness first', 'bakal gym', 'whey',
      'protein', 'creatine', 'yoga', 'pilates', 'boxing', 'badminton', 'pickleball',
      'basketball', 'court rental', 'fun run', 'race kit',
    ],
  },
  {
    bucket: 'self_care',
    terms: [
      'haircut', 'gupit', 'barber', 'barbershop', "bruno's", 'felipe & sons', 'tuf',
      'bench fix', "david's salon", 'tony & jackey', 'salon', 'mani pedi', 'nails', 'waxing',
      'brows', 'lashes', 'facial', 'massage', 'spa', 'nuat thai', 'karada', 'skincare',
      'sunscreen', 'cleanser', 'moisturizer', 'serum', 'makeup', 'perfume', 'pabango',
      'shampoo', 'conditioner', 'soap', 'deodorant', 'toothpaste', 'toothbrush', 'razor',
      'sanitary pads', 'napkin', 'sephora', 'look', 'happy skin', 'sunnies face', 'issy',
      'grwm', 'vice cosmetics',
    ],
  },
  {
    bucket: 'pets',
    terms: [
      'dog food', 'cat food', 'pet food', 'kibbles', 'wet food', 'pet treats', 'dental stick',
      'pet express', 'pet warehouse', 'dogs and the city', 'bow & wow', 'cartimar', 'vet',
      'veterinary', 'anti-rabies', '5-in-1', 'deworm', 'nexgard', 'bravecto', 'tick & flea',
      'pet grooming', 'dog bath', 'pee pad', 'cat litter', 'leash', 'collar', 'pet shampoo',
      'pet toys', 'pet meal prep', 'pet',
    ],
  },

  // 15. Entertainment, Travel, Work, Fees, Gov't & Gifts
  {
    bucket: 'events',
    terms: [
      'cinema', 'sine', 'sm cinema', 'ayala malls cinemas', 'imax', 'movie tickets', 'movie',
      'concert', 'ticketnet', 'sm tickets', 'ticketworld', 'gig', 'museum', 'theme park',
      'enchanted kingdom', 'ocean park',
    ],
  },
  {
    bucket: 'hangouts',
    terms: [
      'bar', 'club', 'inuman', 'beer', 'san miguel', 'red horse', 'soju', 'wine', 'cocktail',
      'karaoke', 'ktv', 'videoke', 'arcade', 'timezone', 'quantum', 'board game', 'bowling',
      'billiards', 'ambag', 'split bill',
    ],
  },
  {
    bucket: 'dates',
    terms: ['date', 'flowers', 'bouquet', 'dangwa', 'photobooth'],
  },
  {
    bucket: 'travel',
    terms: [
      'cebu pacific', 'cebupac', 'pal', 'philippine airlines', 'airasia', 'scoot', 'ana',
      'jal', 'singapore airlines', 'flight', 'airfare', 'baggage', 'travel tax', 'tieza',
      'terminal fee', 'agoda', 'booking.com', 'airbnb', 'klook', 'trip.com', 'hotel', 'resort',
      'staycation', 'hostel', 'beach', 'visa', 'passport', 'pocket wifi', 'roaming',
      'airport lounge', 'forex', 'pasalubong',
    ],
  },
  {
    bucket: 'tuition',
    terms: ['tuition', 'enrollment', 'review center', 'exam fee'],
  },
  {
    bucket: 'courses',
    terms: ['coursera', 'udemy', 'duolingo'],
  },
  {
    bucket: 'books',
    terms: ['books', 'fully booked', 'national book store', 'nbs', 'muji', 'stationery'],
  },
  {
    bucket: 'work_tools',
    terms: [
      'printing', 'photocopy', 'xerox', 'id picture', 'coworking', 'study hub', 'prc',
      'nbi clearance', 'barangay clearance', 'psa', 'notary',
    ],
  },
  {
    bucket: 'bank_fees',
    terms: [
      'instapay', 'pesonet', 'transfer fee', 'atm fee', 'withdrawal fee', 'convenience fee',
      'cash-in fee', 'cash-out fee', 'gcash fee', 'maya fee', 'bank charge', 'annual fee',
      'late fee',
    ],
  },
  {
    bucket: 'taxes',
    terms: ['sss', 'philhealth', 'pag-ibig', 'mp2', 'bir', 'tax', 'cedula'],
  },
  {
    bucket: 'insurance',
    terms: [
      'car insurance', 'travel insurance', 'sun life', 'pru life', 'axa', 'aia', 'manulife',
      'singlife', 'maxicare', 'intellicare', 'medicard', 'insurance', 'hmo',
    ],
  },
  {
    bucket: 'gifts',
    terms: ['gift', 'regalo', 'birthday', 'christmas', 'exchange gift', 'aguinaldo', 'pamasko'],
  },
  {
    bucket: 'family',
    terms: ['allowance', 'remittance'],
  },
  {
    bucket: 'donations',
    terms: ['donation', 'tithe', 'charity'],
  },
  {
    bucket: 'debt',
    terms: ['utang', 'bayad utang', 'interest'],
  },

  // 16. Income buckets
  {
    bucket: 'income_salary',
    txType: 'income',
    terms: ['salary', 'sahod', 'sweldo', 'payroll', 'payday'],
  },
  {
    bucket: 'income_bonus',
    txType: 'income',
    terms: ['13th month', 'bonus', 'incentive', 'commission'],
  },
  {
    bucket: 'income_hustle',
    txType: 'income',
    terms: ['freelance', 'sideline', 'client payment', 'client'],
  },
  {
    bucket: 'income_interest',
    txType: 'income',
    terms: ['dividend', 'interest earned', 'interest'],
  },
  {
    bucket: 'income_cashback',
    txType: 'income',
    terms: ['cashback', 'rebate'],
  },
  {
    bucket: 'income_payback',
    txType: 'income',
    terms: ['refund', 'reimbursement', 'bayad utang'],
  },
  {
    bucket: 'income_business',
    txType: 'income',
    terms: ['sold', 'benta', 'profit', 'payout', 'income', 'received'],
  },
];

interface CompiledTermRule {
  term: string;
  bucket: CategoryBucketKey;
  txType: 'expense' | 'income';
  isMultiWord: boolean;
}

/**
 * Pre-compiled flat index sorted by descending phrase length so multi-word phrases
 * (e.g. "water bill", "water refill", "car insurance", "grabfood") always match BEFORE
 * shorter single words ("water", "car", "grab").
 */
const COMPILED_RULES: CompiledTermRule[] = (() => {
  const seen = new Set<string>();
  const flat: CompiledTermRule[] = [];
  for (const grp of AUTO_CATEGORY_GROUPS) {
    const txType = grp.txType ?? 'expense';
    for (const rawTerm of grp.terms) {
      const term = rawTerm.trim().toLowerCase();
      if (!term) continue;
      const key = `${txType}:${term}`;
      if (seen.has(key)) continue;
      seen.add(key);
      flat.push({
        term,
        bucket: grp.bucket,
        txType,
        isMultiWord: term.includes(' '),
      });
    }
  }
  flat.sort((a, b) => b.term.length - a.term.length);
  return flat;
})();

export const DICTIONARY_TERM_COUNT = COMPILED_RULES.length;

export function resolveCategoryForBucket(
  bucket: CategoryBucketKey,
  categories: BudgetCategory[],
  txType: TransactionType = 'expense'
): BudgetCategory | undefined {
  const pool =
    txType === 'income'
      ? categories.filter((c) => c.categoryType === 'income')
      : categories.filter((c) => c.categoryType !== 'income');
  if (pool.length === 0) return undefined;

  const mapping = BUCKET_CATEGORY_MAP[bucket];
  if (!mapping) return undefined;

  for (const hint of mapping.hints) {
    const found = pool.find((c) => c.name.toLowerCase().includes(hint));
    if (found) return found;
  }
  return undefined;
}

export function matchDictionaryBucket(
  text: string,
  txType: 'expense' | 'income' = 'expense'
): {bucket: CategoryBucketKey; term: string; label: string} | null {
  const clean = text.trim().toLowerCase();
  if (clean.length < 2) return null;

  for (const rule of COMPILED_RULES) {
    if (rule.txType !== txType) continue;
    if (termMatchesText(clean, rule.term)) {
      return {
        bucket: rule.bucket,
        term: rule.term,
        label: BUCKET_CATEGORY_MAP[rule.bucket]?.label ?? 'General',
      };
    }
  }
  return null;
}

/**
 * Local, synchronous auto-category engine for Quick Entry:
 * Precedence 1: User's own past transaction history (beats built-in defaults).
 * Precedence 2: Longest multi-word phrase match from 500+ PH & everyday dictionary (strict boundaries).
 * Precedence 3: Direct match against user's category names (supports custom categories).
 * Precedence 4: Single-word dictionary match (strict \b word boundaries for short tokens <= 3 chars).
 * Precedence 5: Weaker single-token history fallback.
 */
export function suggestCategory(
  text: string,
  recentTransactions: Pick<
    Transaction,
    'type' | 'merchant' | 'note' | 'categoryId' | 'date' | 'isReconciliation'
  >[],
  categories: BudgetCategory[],
  txType: TransactionType = 'expense'
): CategorySuggestionResult | null {
  if (txType === 'transfer') return null;
  const clean = text.trim().toLowerCase();
  if (clean.length < 2) return null;

  const pool =
    txType === 'income'
      ? categories.filter((c) => c.categoryType === 'income')
      : categories.filter((c) => c.categoryType !== 'income');
  if (pool.length === 0) return null;

  const poolById = new Map(pool.map((c) => [c.id, c]));

  // Preserve digit-containing merchant phrases (e.g. "24 chicken", "150 711", "blk 513", "5-in-1")
  // by keeping a version that only strips a leading amount/math expression.
  const withoutLeadingAmount = clean
    .replace(/#[a-z0-9_-]+/gi, ' ')
    .replace(/[₱$€£¥₩฿₫₹]/g, ' ')
    .replace(/^[+-]?\s*\d+(?:[.,]\d+)?[km]?(?:\s*[+\-*/×÷−]\s*\d+(?:[.,]\d+)?[km]?)+\s+/i, ' ')
    .replace(/^[+-]?\s*\d+(?:[.,]\d+)?[km]?\s+/i, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip hashtags, currency symbols/words, amounts, and connector words
  const cleanedText = clean
    .replace(/#[a-z0-9_-]+/gi, ' ')
    .replace(/[₱$€£¥₩฿₫₹]/g, ' ')
    .replace(/\b\d+(?:[.,]\d+)?[km]?\b/gi, ' ')
    .replace(
      /\b(php|usd|thb|baht|jpy|yen|sgd|krw|won|eur|gbp|hkd|twd|aud|cad|pesos?|dollars?|euros?|pounds?)\b/gi,
      ' '
    )
    .replace(/\b(at|on|via|using|from|to|for|today|yesterday)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleanedText.length < 2 && withoutLeadingAmount.length < 2) return null;

  const tokens = cleanedText.split(/[^a-z0-9&'+.-]+/).filter((t) => t.length >= 2);

  // Precedence 1: Strong User History match (normalized exact or full-merchant substring match)
  const strongHistoryScores = new Map<string, {score: number; latestDate: string; term: string}>();
  const weakHistoryScores = new Map<string, {score: number; latestDate: string; term: string}>();

  for (const tx of recentTransactions) {
    if (tx.isReconciliation || tx.type !== txType) continue;
    if (!tx.categoryId || !poolById.has(tx.categoryId)) continue;
    const pastMerchant = (tx.merchant || '').trim().toLowerCase();
    const pastNote = (tx.note || '').trim().toLowerCase();
    if (!pastMerchant && !pastNote) continue;

    if (
      pastMerchant.length >= 3 &&
      (termMatchesText(cleanedText, pastMerchant) ||
        (cleanedText.length >= 3 && pastMerchant.includes(cleanedText)))
    ) {
      const weight = pastMerchant === cleanedText ? 6 : 4;
      const prev = strongHistoryScores.get(tx.categoryId);
      strongHistoryScores.set(tx.categoryId, {
        score: (prev?.score ?? 0) + weight,
        latestDate: !prev || tx.date > prev.latestDate ? tx.date : prev.latestDate,
        term: prev && prev.score >= weight ? prev.term : pastMerchant,
      });
      continue;
    }

    let weakWeight = 0;
    let weakTerm = '';
    if (pastMerchant.length >= 3) {
      const strongToken = tokens.find(
        (tok) => tok.length >= 4 && termMatchesText(pastMerchant, tok)
      );
      if (strongToken) {
        weakWeight = 2;
        weakTerm = strongToken;
      }
    }
    if (weakWeight === 0 && pastNote.length >= 3) {
      const noteToken = tokens.find((tok) => tok.length >= 4 && termMatchesText(pastNote, tok));
      if (noteToken) {
        weakWeight = 1;
        weakTerm = noteToken;
      }
    }
    if (weakWeight > 0) {
      const prev = weakHistoryScores.get(tx.categoryId);
      weakHistoryScores.set(tx.categoryId, {
        score: (prev?.score ?? 0) + weakWeight,
        latestDate: !prev || tx.date > prev.latestDate ? tx.date : prev.latestDate,
        term: prev && prev.score >= weakWeight ? prev.term : weakTerm,
      });
    }
  }

  const pickBestScore = (
    scores: Map<string, {score: number; latestDate: string; term: string}>
  ): CategorySuggestionResult | null => {
    if (scores.size === 0) return null;
    let bestId: string | null = null;
    let bestScore = -1;
    let bestDate = '';
    let bestTerm = '';
    for (const [catId, info] of scores.entries()) {
      if (info.score > bestScore || (info.score === bestScore && info.latestDate > bestDate)) {
        bestId = catId;
        bestScore = info.score;
        bestDate = info.latestDate;
        bestTerm = info.term;
      }
    }
    if (!bestId) return null;
    const cat = poolById.get(bestId);
    return cat ? {category: cat, source: 'history', matchedTerm: bestTerm} : null;
  };

  const strongHistoryHit = pickBestScore(strongHistoryScores);
  if (strongHistoryHit) return strongHistoryHit;

  // Precedence 2: Longest multi-word phrase match from 500+ term dictionary (beats single-word collisions
  // like "water bill" vs "water refill" and "car insurance" vs "car")
  for (const rule of COMPILED_RULES) {
    if (rule.txType !== txType || !rule.isMultiWord) continue;
    const targetText = /\d/.test(rule.term) ? withoutLeadingAmount : cleanedText;
    if (termMatchesText(targetText, rule.term)) {
      const cat = resolveCategoryForBucket(rule.bucket, pool, txType);
      if (cat) {
        return {category: cat, source: 'keyword', matchedTerm: rule.term};
      }
    }
  }

  // Precedence 3: Single-word dictionary match (longest first, strict word boundaries)
  for (const rule of COMPILED_RULES) {
    if (rule.txType !== txType || rule.isMultiWord) continue;
    const targetText = /\d/.test(rule.term) ? withoutLeadingAmount : cleanedText;
    if (termMatchesText(targetText, rule.term)) {
      const cat = resolveCategoryForBucket(rule.bucket, pool, txType);
      if (cat) {
        return {category: cat, source: 'keyword', matchedTerm: rule.term};
      }
    }
  }

  // Precedence 4: Direct match against user's custom category names
  const longTokens = tokens.filter((t) => t.length >= 3);
  if (longTokens.length > 0) {
    const directCat = pool.find((c) => {
      const catWords = c.name.toLowerCase().split(/[^a-z0-9]+/);
      return longTokens.some((tok) =>
        catWords.some((w) => w.startsWith(tok) || (tok.startsWith(w) && w.length >= 3))
      );
    });
    if (directCat) {
      return {category: directCat, source: 'direct', matchedTerm: directCat.name};
    }
  }

  // Precedence 5: Weaker single-token history fallback
  return pickBestScore(weakHistoryScores);
}
