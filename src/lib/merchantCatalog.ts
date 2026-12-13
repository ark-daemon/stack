import type {BudgetCategory, Transaction, TransactionType} from '../types/finance';

export type CategoryBucketKey =
  | 'dining'
  | 'snacks'
  | 'coffee'
  | 'delivery'
  | 'groceries'
  | 'commute'
  | 'rides'
  | 'fuel'
  | 'tolls'
  | 'car_care'
  | 'rent'
  | 'electric'
  | 'water'
  | 'internet'
  | 'mobile'
  | 'upkeep'
  | 'home_goods'
  | 'online_shopping'
  | 'clothes'
  | 'tech'
  | 'streaming'
  | 'cloud_ai'
  | 'games'
  | 'apps'
  | 'meds'
  | 'doctor'
  | 'fitness'
  | 'self_care'
  | 'pets'
  | 'events'
  | 'hangouts'
  | 'dates'
  | 'travel'
  | 'books'
  | 'courses'
  | 'tuition'
  | 'work_tools'
  | 'gifts'
  | 'family'
  | 'donations'
  | 'bank_fees'
  | 'insurance'
  | 'taxes'
  | 'debt'
  | 'income_salary'
  | 'income_hustle'
  | 'income_bonus'
  | 'income_interest'
  | 'income_cashback'
  | 'income_payback'
  | 'income_business';

export interface MerchantCatalogEntry {
  id: string;
  name: string;
  aliases: string[];
  categoryBucket: CategoryBucketKey;
  categoryLabel: string;
  domain?: string;
  brandId?: string;
  type?: 'expense' | 'income';
}

export const MERCHANT_CATALOG: MerchantCatalogEntry[] = [
  // --- Food: Fast Food & Casual Dining ---
  {id: 'jollibee', name: 'Jollibee', aliases: ['jolli', 'jabi', 'jb'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'jollibee.com.ph', brandId: 'jollibee'},
  {id: 'mcdonalds', name: "McDonald's", aliases: ['mcdo', 'mcdonalds', 'mcd'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'mcdonalds.com.ph', brandId: 'mcdonalds'},
  {id: 'kfc', name: 'KFC', aliases: ['kentucky'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'kfc.com.ph', brandId: 'kfc'},
  {id: 'chowking', name: 'Chowking', aliases: ['chow'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'chowking.ph', brandId: 'chowking'},
  {id: 'mang_inasal', name: 'Mang Inasal', aliases: ['inasal', 'manginasal'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'manginasal.ph', brandId: 'manginasal'},
  {id: 'greenwich', name: 'Greenwich', aliases: ['greenwich pizza'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'greenwich.com.ph', brandId: 'greenwich'},
  {id: 'shakeys', name: "Shakey's", aliases: ['shakeys', 'shakeys pizza'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'shakeyspizza.ph', brandId: 'shakeys'},
  {id: 'pizzahut', name: 'Pizza Hut', aliases: ['pizzahut'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'pizzahut.com.ph', brandId: 'pizzahut'},
  {id: 'dominos', name: "Domino's", aliases: ['dominos', 'dominos pizza'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'dominospizza.ph'},
  {id: 'yellowcab', name: 'Yellow Cab', aliases: ['yellowcab'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'yellowcabpizza.com'},
  {id: 'angelspizza', name: "Angel's Pizza", aliases: ['angels pizza'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'angelspizza.com.ph'},
  {id: 'burgerking', name: 'Burger King', aliases: ['bk'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'burgerking.com.ph', brandId: 'burgerking'},
  {id: 'wendys', name: "Wendy's", aliases: ['wendys'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'wendys.com.ph'},
  {id: 'armynavy', name: 'Army Navy', aliases: ['armynavy'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'armynavy.com.ph'},
  {id: 'popeyes', name: 'Popeyes', aliases: ['popeye'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'popeyes.ph', brandId: 'popeyes'},
  {id: 'bonchon', name: 'Bonchon', aliases: ['bon chon'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'bonchon.com.ph', brandId: 'bonchon'},
  {id: 'frankies', name: "Frankie's", aliases: ['frankies', 'frankies wings'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'frankiesnywings.com'},
  {id: '24chicken', name: '24 Chicken', aliases: ['24chicken', '24c'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: '24chicken.com', brandId: '24chicken'},
  {id: 'kanto', name: 'Kanto Freestyle', aliases: ['kanto'], categoryBucket: 'dining', categoryLabel: 'Dining'},
  {id: 'andoks', name: "Andok's", aliases: ['andoks'], categoryBucket: 'dining', categoryLabel: 'Dining'},
  {id: 'baliwag', name: 'Baliwag Lechon', aliases: ['baliwag'], categoryBucket: 'dining', categoryLabel: 'Dining'},
  {id: 'chooks', name: 'Chooks-to-Go', aliases: ['chooks'], categoryBucket: 'dining', categoryLabel: 'Dining'},
  {id: 'kennyrogers', name: 'Kenny Rogers', aliases: ['kenny'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'kennyrogersdelivery.com.ph'},
  {id: 'maxs', name: "Max's", aliases: ['maxs', 'maxs restaurant'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'maxschicken.com'},
  {id: 'pancakehouse', name: 'Pancake House', aliases: ['pancake'], categoryBucket: 'dining', categoryLabel: 'Dining', domain: 'pancakehouse.com.ph'},
  {id: 'manam', name: 'Manam', aliases: [], categoryBucket: 'dining', categoryLabel: 'Dining'},
  {id: 'marugame', name: 'Marugame Udon', aliases: ['marugame'], categoryBucket: 'dining', categoryLabel: 'Dining'},
  {id: 'ramennagi', name: 'Ramen Nagi', aliases: ['nagi'], categoryBucket: 'dining', categoryLabel: 'Dining'},
  {id: 'mendokoro', name: 'Mendokoro Ramenba', aliases: ['mendokoro', 'yushoken'], categoryBucket: 'dining', categoryLabel: 'Dining'},
  {id: 'dintaifung', name: 'Din Tai Fung', aliases: ['dtf'], categoryBucket: 'dining', categoryLabel: 'Dining'},
  {id: 'pepperlunch', name: 'Pepper Lunch', aliases: [], categoryBucket: 'dining', categoryLabel: 'Dining'},
  {id: 'marygrace', name: 'Mary Grace', aliases: [], categoryBucket: 'dining', categoryLabel: 'Dining'},
  {id: 'contis', name: "Conti's", aliases: ['contis'], categoryBucket: 'dining', categoryLabel: 'Dining'},
  {id: 'wildflour', name: 'Wildflour', aliases: [], categoryBucket: 'dining', categoryLabel: 'Dining'},
  {id: 'potatocorner', name: 'Potato Corner', aliases: ['potcor'], categoryBucket: 'snacks', categoryLabel: 'Snacks', domain: 'potatocorner.com'},
  {id: 'krispykreme', name: 'Krispy Kreme', aliases: ['kk'], categoryBucket: 'snacks', categoryLabel: 'Snacks', domain: 'krispykreme.com.ph'},
  {id: 'jco', name: 'J.CO Donuts', aliases: ['jco', 'j.co'], categoryBucket: 'snacks', categoryLabel: 'Snacks'},
  {id: 'goldilocks', name: 'Goldilocks', aliases: [], categoryBucket: 'snacks', categoryLabel: 'Snacks', domain: 'goldilocks.com.ph'},
  {id: 'redribbon', name: 'Red Ribbon', aliases: [], categoryBucket: 'snacks', categoryLabel: 'Snacks', domain: 'redribbonbakeshop.com.ph'},
  {id: 'pandemanila', name: 'Pan de Manila', aliases: ['pdm'], categoryBucket: 'snacks', categoryLabel: 'Snacks'},
  {id: 'dairyqueen', name: 'Dairy Queen', aliases: ['dq'], categoryBucket: 'snacks', categoryLabel: 'Snacks', domain: 'dairyqueen.com.ph'},
  {id: 'mixue', name: 'Mixue', aliases: [], categoryBucket: 'snacks', categoryLabel: 'Snacks'},

  // --- Coffee, Tea & Drinks ---
  {id: 'starbucks', name: 'Starbucks', aliases: ['sb', 'sbux', 'starb'], categoryBucket: 'coffee', categoryLabel: 'Coffee', domain: 'starbucks.ph', brandId: 'starbucks'},
  {id: 'pickupcoffee', name: 'Pickup Coffee', aliases: ['pickup', 'pick up coffee'], categoryBucket: 'coffee', categoryLabel: 'Coffee', domain: 'pickupcoffee.com', brandId: 'pickupcoffee'},
  {id: 'zuscoffee', name: 'ZUS Coffee', aliases: ['zus'], categoryBucket: 'coffee', categoryLabel: 'Coffee', domain: 'zuscoffee.com', brandId: 'zuscoffee'},
  {id: 'dunkin', name: "Dunkin'", aliases: ['dunkin', 'dunkin donuts', 'dd'], categoryBucket: 'coffee', categoryLabel: 'Coffee', domain: 'dunkin.ph', brandId: 'dunkin'},
  {id: 'timhortons', name: 'Tim Hortons', aliases: ['tims', 'tim horton'], categoryBucket: 'coffee', categoryLabel: 'Coffee', domain: 'timhortons.ph', brandId: 'timhortons'},
  {id: 'boscoffee', name: "Bo's Coffee", aliases: ['bos coffee', "bo's", 'bos'], categoryBucket: 'coffee', categoryLabel: 'Coffee', domain: 'boscoffee.com', brandId: 'boscoffee'},
  {id: 'cbtl', name: 'Coffee Bean & Tea Leaf', aliases: ['cbtl', 'coffee bean'], categoryBucket: 'coffee', categoryLabel: 'Coffee', domain: 'coffeebean.com.ph'},
  {id: 'highlands', name: 'Highlands Coffee', aliases: ['highlands'], categoryBucket: 'coffee', categoryLabel: 'Coffee'},
  {id: 'butfirstcoffee', name: 'But First, Coffee', aliases: ['but first coffee', 'bfc'], categoryBucket: 'coffee', categoryLabel: 'Coffee'},
  {id: 'coco', name: 'CoCo Fresh Tea', aliases: ['coco', 'coco milk tea'], categoryBucket: 'coffee', categoryLabel: 'Coffee', domain: 'cocofreshtea.ph'},
  {id: 'gongcha', name: 'Gong Cha', aliases: ['gongcha'], categoryBucket: 'coffee', categoryLabel: 'Coffee'},
  {id: 'chagee', name: 'Chagee', aliases: [], categoryBucket: 'coffee', categoryLabel: 'Coffee'},

  // --- Food Delivery & Ride-Hailing & Courier ---
  {id: 'grabfood', name: 'GrabFood', aliases: ['grab food', 'gfood'], categoryBucket: 'delivery', categoryLabel: 'Delivery', domain: 'grab.com', brandId: 'grabfood'},
  {id: 'foodpanda', name: 'Foodpanda', aliases: ['fp', 'panda'], categoryBucket: 'delivery', categoryLabel: 'Delivery', domain: 'foodpanda.ph', brandId: 'foodpanda'},
  {id: 'grab', name: 'Grab', aliases: ['grabcar', 'grabtaxi', 'grabshare'], categoryBucket: 'rides', categoryLabel: 'Rides', domain: 'grab.com', brandId: 'grab'},
  {id: 'angkas', name: 'Angkas', aliases: [], categoryBucket: 'rides', categoryLabel: 'Rides', domain: 'angkas.com', brandId: 'angkas'},
  {id: 'moveit', name: 'Move It', aliases: ['moveit'], categoryBucket: 'rides', categoryLabel: 'Rides', domain: 'moveit.com.ph', brandId: 'moveit'},
  {id: 'joyride', name: 'JoyRide', aliases: ['joy ride'], categoryBucket: 'rides', categoryLabel: 'Rides', domain: 'joyride.com.ph', brandId: 'joyride'},
  {id: 'indrive', name: 'InDrive', aliases: ['in drive'], categoryBucket: 'rides', categoryLabel: 'Rides', domain: 'indrive.com', brandId: 'indrive'},
  {id: 'lalamove', name: 'Lalamove', aliases: ['lala'], categoryBucket: 'rides', categoryLabel: 'Rides', domain: 'lalamove.com', brandId: 'lalamove'},
  {id: 'lbc', name: 'LBC Express', aliases: ['lbc'], categoryBucket: 'rides', categoryLabel: 'Rides', domain: 'lbcexpress.com'},
  {id: 'jnt', name: 'J&T Express', aliases: ['j&t', 'jnt'], categoryBucket: 'rides', categoryLabel: 'Rides', domain: 'jtexpress.ph'},

  // --- Fuel & Tolls ---
  {id: 'petron', name: 'Petron', aliases: ['petr'], categoryBucket: 'fuel', categoryLabel: 'Fuel', domain: 'petron.com', brandId: 'petron'},
  {id: 'shell', name: 'Shell', aliases: ['shell gas', 'pilipinas shell'], categoryBucket: 'fuel', categoryLabel: 'Fuel', domain: 'shell.com.ph', brandId: 'shell'},
  {id: 'caltex', name: 'Caltex', aliases: [], categoryBucket: 'fuel', categoryLabel: 'Fuel', domain: 'caltex.com', brandId: 'caltex'},
  {id: 'unioil', name: 'Unioil', aliases: [], categoryBucket: 'fuel', categoryLabel: 'Fuel', domain: 'unioil.com', brandId: 'unioil'},
  {id: 'cleanfuel', name: 'Cleanfuel', aliases: ['clean fuel'], categoryBucket: 'fuel', categoryLabel: 'Fuel', domain: 'cleanfuel.ph', brandId: 'cleanfuel'},
  {id: 'seaoil', name: 'Seaoil', aliases: [], categoryBucket: 'fuel', categoryLabel: 'Fuel', domain: 'seaoil.com.ph'},
  {id: 'easytrip', name: 'Easytrip RFID', aliases: ['easytrip'], categoryBucket: 'tolls', categoryLabel: 'Tolls & Park', domain: 'easytrip.ph'},
  {id: 'autosweep', name: 'Autosweep RFID', aliases: ['autosweep'], categoryBucket: 'tolls', categoryLabel: 'Tolls & Park', domain: 'autosweeprfid.com'},

  // --- Utilities & Telcos ---
  {id: 'meralco', name: 'Meralco', aliases: ['mera'], categoryBucket: 'electric', categoryLabel: 'Electric', domain: 'meralco.com.ph', brandId: 'meralco'},
  {id: 'maynilad', name: 'Maynilad', aliases: [], categoryBucket: 'water', categoryLabel: 'Water', domain: 'mayniladwater.com.ph', brandId: 'maynilad'},
  {id: 'manilawater', name: 'Manila Water', aliases: ['manilawater'], categoryBucket: 'water', categoryLabel: 'Water', domain: 'manilawater.com', brandId: 'manilawater'},
  {id: 'pldt', name: 'PLDT', aliases: ['pldt home', 'pldt fiber'], categoryBucket: 'internet', categoryLabel: 'Internet', domain: 'pldt.com', brandId: 'pldt'},
  {id: 'converge', name: 'Converge', aliases: ['converge ict', 'converge fiber'], categoryBucket: 'internet', categoryLabel: 'Internet', domain: 'convergeict.com', brandId: 'converge'},
  {id: 'globe', name: 'Globe', aliases: ['gfiber', 'globe telecom', 'globe postpaid'], categoryBucket: 'mobile', categoryLabel: 'Mobile', domain: 'globe.com.ph', brandId: 'globe'},
  {id: 'smart', name: 'Smart', aliases: ['smart bro', 'tnt', 'smart postpaid'], categoryBucket: 'mobile', categoryLabel: 'Mobile', domain: 'smart.com.ph', brandId: 'smart'},
  {id: 'dito', name: 'DITO', aliases: ['dito telecom'], categoryBucket: 'mobile', categoryLabel: 'Mobile', domain: 'dito.ph', brandId: 'dito'},
  {id: 'gomo', name: 'GOMO', aliases: ['gomo sim'], categoryBucket: 'mobile', categoryLabel: 'Mobile', domain: 'gomo.ph', brandId: 'gomo'},
  {id: 'starlink', name: 'Starlink', aliases: [], categoryBucket: 'internet', categoryLabel: 'Internet', domain: 'starlink.com'},

  // --- Groceries & Convenience ---
  {id: 'sm', name: 'SM Supermarket', aliases: ['sm hypermarket', 'savemore', 'sm markets', 'sm'], categoryBucket: 'groceries', categoryLabel: 'Groceries', domain: 'smmarkets.ph', brandId: 'sm'},
  {id: 'puregold', name: 'Puregold', aliases: [], categoryBucket: 'groceries', categoryLabel: 'Groceries', domain: 'puregold.com.ph', brandId: 'puregold'},
  {id: 'robinsons', name: 'Robinsons Supermarket', aliases: ['robinsons', 'rob supermarket'], categoryBucket: 'groceries', categoryLabel: 'Groceries', domain: 'robinsonssupermarket.com.ph', brandId: 'robinsons'},
  {id: 'snr', name: 'S&R', aliases: ['s&r', 'snr', 's&r membership'], categoryBucket: 'groceries', categoryLabel: 'Groceries', domain: 'snrshopping.com', brandId: 'snr'},
  {id: 'landers', name: 'Landers Superstore', aliases: ['landers'], categoryBucket: 'groceries', categoryLabel: 'Groceries', domain: 'landers.ph', brandId: 'landers'},
  {id: 'dali', name: 'Dali', aliases: ['dali everyday'], categoryBucket: 'groceries', categoryLabel: 'Groceries', domain: 'dali.ph', brandId: 'dali'},
  {id: 'alfamart', name: 'Alfamart', aliases: ['alfa'], categoryBucket: 'groceries', categoryLabel: 'Groceries', domain: 'alfamart.com.ph', brandId: 'alfamart'},
  {id: '7eleven', name: '7-Eleven', aliases: ['711', '7-11', 'seven eleven'], categoryBucket: 'groceries', categoryLabel: 'Groceries', domain: '7-eleven.com.ph', brandId: '7eleven'},
  {id: 'lawson', name: 'Lawson', aliases: [], categoryBucket: 'groceries', categoryLabel: 'Groceries', domain: 'lawson-philippines.com', brandId: 'lawson'},
  {id: 'unclejohns', name: "Uncle John's", aliases: ['uncle johns', 'ministop'], categoryBucket: 'groceries', categoryLabel: 'Groceries', domain: 'unclejohns.ph', brandId: 'unclejohns'},
  {id: 'waltermart', name: 'WalterMart', aliases: [], categoryBucket: 'groceries', categoryLabel: 'Groceries'},
  {id: 'osave', name: 'O!Save', aliases: ['osave'], categoryBucket: 'groceries', categoryLabel: 'Groceries'},

  // --- E-Commerce, Apparel & Shopping ---
  {id: 'shopee', name: 'Shopee', aliases: ['shp'], categoryBucket: 'online_shopping', categoryLabel: 'Online', domain: 'shopee.ph', brandId: 'shopee'},
  {id: 'lazada', name: 'Lazada', aliases: ['laz'], categoryBucket: 'online_shopping', categoryLabel: 'Online', domain: 'lazada.com.ph', brandId: 'lazada'},
  {id: 'tiktokshop', name: 'TikTok Shop', aliases: ['tiktok'], categoryBucket: 'online_shopping', categoryLabel: 'Online', domain: 'tiktok.com', brandId: 'tiktokshop'},
  {id: 'shein', name: 'Shein', aliases: [], categoryBucket: 'clothes', categoryLabel: 'Clothes', domain: 'shein.com', brandId: 'shein'},
  {id: 'uniqlo', name: 'Uniqlo', aliases: [], categoryBucket: 'clothes', categoryLabel: 'Clothes', domain: 'uniqlo.com', brandId: 'uniqlo'},
  {id: 'hm', name: 'H&M', aliases: ['h&m', 'hm'], categoryBucket: 'clothes', categoryLabel: 'Clothes', domain: 'hm.com'},
  {id: 'zara', name: 'Zara', aliases: [], categoryBucket: 'clothes', categoryLabel: 'Clothes', domain: 'zara.com'},
  {id: 'nike', name: 'Nike', aliases: [], categoryBucket: 'clothes', categoryLabel: 'Clothes', domain: 'nike.com', brandId: 'nike'},
  {id: 'adidas', name: 'Adidas', aliases: [], categoryBucket: 'clothes', categoryLabel: 'Clothes', domain: 'adidas.com.ph'},
  {id: 'zalora', name: 'Zalora', aliases: [], categoryBucket: 'clothes', categoryLabel: 'Clothes', domain: 'zalora.com.ph'},
  {id: 'amazon', name: 'Amazon', aliases: ['amzn'], categoryBucket: 'online_shopping', categoryLabel: 'Online', domain: 'amazon.com', brandId: 'amazon'},
  {id: 'temu', name: 'Temu', aliases: [], categoryBucket: 'online_shopping', categoryLabel: 'Online', domain: 'temu.com'},
  {id: 'ikea', name: 'IKEA', aliases: [], categoryBucket: 'home_goods', categoryLabel: 'Home Goods', domain: 'ikea.com', brandId: 'ikea'},
  {id: 'mrdiy', name: 'Mr. DIY', aliases: ['mr diy', 'mrdiy'], categoryBucket: 'home_goods', categoryLabel: 'Home Goods', domain: 'mrdiy.com'},
  {id: 'datablitz', name: 'DataBlitz', aliases: [], categoryBucket: 'tech', categoryLabel: 'Tech', domain: 'ecommerce.datablitz.com.ph'},
  {id: 'powermac', name: 'Power Mac Center', aliases: ['power mac'], categoryBucket: 'tech', categoryLabel: 'Tech', domain: 'powermaccenter.com'},
  {id: 'nbs', name: 'National Book Store', aliases: ['nbs'], categoryBucket: 'books', categoryLabel: 'Books', domain: 'nationalbookstore.com'},
  {id: 'fullybooked', name: 'Fully Booked', aliases: [], categoryBucket: 'books', categoryLabel: 'Books', domain: 'fullybookedonline.com'},

  // --- Health, Pharmacy & Fitness ---
  {id: 'mercurydrug', name: 'Mercury Drug', aliases: ['mercury'], categoryBucket: 'meds', categoryLabel: 'Meds', domain: 'mercurydrug.com', brandId: 'mercurydrug'},
  {id: 'watsons', name: 'Watsons', aliases: ['watson'], categoryBucket: 'meds', categoryLabel: 'Meds', domain: 'watsons.com.ph', brandId: 'watsons'},
  {id: 'southstardrug', name: 'Southstar Drug', aliases: ['southstar'], categoryBucket: 'meds', categoryLabel: 'Meds', domain: 'southstardrug.com.ph'},
  {id: 'tgp', name: 'The Generics Pharmacy', aliases: ['tgp'], categoryBucket: 'meds', categoryLabel: 'Meds', domain: 'tgp.com.ph'},
  {id: 'anytimefitness', name: 'Anytime Fitness', aliases: ['af'], categoryBucket: 'fitness', categoryLabel: 'Fitness', domain: 'anytimefitness.ph'},
  {id: 'maxicare', name: 'Maxicare', aliases: [], categoryBucket: 'insurance', categoryLabel: 'Insurance', domain: 'maxicare.com.ph', brandId: 'maxicare'},

  // --- Streaming, AI, Tech & Gaming ---
  {id: 'netflix', name: 'Netflix', aliases: ['nf'], categoryBucket: 'streaming', categoryLabel: 'Streaming', domain: 'netflix.com', brandId: 'netflix'},
  {id: 'spotify', name: 'Spotify', aliases: [], categoryBucket: 'streaming', categoryLabel: 'Streaming', domain: 'spotify.com', brandId: 'spotify'},
  {id: 'youtube', name: 'YouTube', aliases: ['yt', 'youtube premium', 'yt premium'], categoryBucket: 'streaming', categoryLabel: 'Streaming', domain: 'youtube.com', brandId: 'youtube'},
  {id: 'disneyplus', name: 'Disney+', aliases: ['disney', 'disney plus'], categoryBucket: 'streaming', categoryLabel: 'Streaming', domain: 'disneyplus.com', brandId: 'disney'},
  {id: 'primevideo', name: 'Prime Video', aliases: ['amazon prime'], categoryBucket: 'streaming', categoryLabel: 'Streaming', domain: 'primevideo.com'},
  {id: 'apple', name: 'Apple', aliases: ['icloud', 'icloud+', 'apple one', 'apple music', 'app store'], categoryBucket: 'apps', categoryLabel: 'Apps', domain: 'apple.com', brandId: 'apple'},
  {id: 'google', name: 'Google', aliases: ['google one', 'google play', 'play store'], categoryBucket: 'cloud_ai', categoryLabel: 'Cloud & AI', domain: 'google.com', brandId: 'google'},
  {id: 'chatgpt', name: 'ChatGPT', aliases: ['openai', 'gpt'], categoryBucket: 'cloud_ai', categoryLabel: 'Cloud & AI', domain: 'openai.com', brandId: 'chatgpt'},
  {id: 'claude', name: 'Claude', aliases: ['anthropic'], categoryBucket: 'cloud_ai', categoryLabel: 'Cloud & AI', domain: 'claude.ai', brandId: 'claude'},
  {id: 'gemini', name: 'Google Gemini', aliases: ['gemini'], categoryBucket: 'cloud_ai', categoryLabel: 'Cloud & AI', domain: 'gemini.google.com', brandId: 'google'},
  {id: 'cursor', name: 'Cursor', aliases: [], categoryBucket: 'cloud_ai', categoryLabel: 'Cloud & AI', domain: 'cursor.com'},
  {id: 'vercel', name: 'Vercel', aliases: [], categoryBucket: 'cloud_ai', categoryLabel: 'Cloud & AI', domain: 'vercel.com', brandId: 'vercel'},
  {id: 'supabase', name: 'Supabase', aliases: [], categoryBucket: 'cloud_ai', categoryLabel: 'Cloud & AI', domain: 'supabase.com', brandId: 'supabase'},
  {id: 'github', name: 'GitHub', aliases: ['github copilot'], categoryBucket: 'cloud_ai', categoryLabel: 'Cloud & AI', domain: 'github.com', brandId: 'github'},
  {id: 'canva', name: 'Canva', aliases: [], categoryBucket: 'cloud_ai', categoryLabel: 'Cloud & AI', domain: 'canva.com', brandId: 'canva'},
  {id: 'notion', name: 'Notion', aliases: [], categoryBucket: 'cloud_ai', categoryLabel: 'Cloud & AI', domain: 'notion.so', brandId: 'notion'},
  {id: 'figma', name: 'Figma', aliases: [], categoryBucket: 'cloud_ai', categoryLabel: 'Cloud & AI', domain: 'figma.com', brandId: 'figma'},
  {id: 'adobe', name: 'Adobe', aliases: ['creative cloud'], categoryBucket: 'cloud_ai', categoryLabel: 'Cloud & AI', domain: 'adobe.com', brandId: 'adobe'},
  {id: 'microsoft', name: 'Microsoft 365', aliases: ['microsoft', 'office 365', 'onedrive'], categoryBucket: 'cloud_ai', categoryLabel: 'Cloud & AI', domain: 'microsoft.com', brandId: 'microsoft'},
  {id: 'steam', name: 'Steam', aliases: [], categoryBucket: 'games', categoryLabel: 'Games', domain: 'steampowered.com', brandId: 'steam'},
  {id: 'playstation', name: 'PlayStation', aliases: ['psn', 'ps plus', 'ps5'], categoryBucket: 'games', categoryLabel: 'Games', domain: 'playstation.com', brandId: 'playstation'},
  {id: 'xbox', name: 'Xbox', aliases: ['xbox game pass', 'game pass'], categoryBucket: 'games', categoryLabel: 'Games', domain: 'xbox.com', brandId: 'xbox'},
  {id: 'nintendo', name: 'Nintendo', aliases: ['nintendo eshop', 'switch online'], categoryBucket: 'games', categoryLabel: 'Games', domain: 'nintendo.com', brandId: 'nintendo'},
  {id: 'valorant', name: 'Riot Games', aliases: ['valorant', 'riot', 'riot games', 'league of legends', 'vp'], categoryBucket: 'games', categoryLabel: 'Games', domain: 'riotgames.com', brandId: 'valorant'},
  {id: 'codashop', name: 'Codashop', aliases: ['coda'], categoryBucket: 'games', categoryLabel: 'Games', domain: 'codashop.com'},
  {id: 'discord', name: 'Discord Nitro', aliases: ['discord'], categoryBucket: 'games', categoryLabel: 'Games', domain: 'discord.com'},

  // --- Travel ---
  {id: 'cebupacific', name: 'Cebu Pacific', aliases: ['cebupac', 'ceb pac'], categoryBucket: 'travel', categoryLabel: 'Travel', domain: 'cebupacificair.com', brandId: 'cebupacific'},
  {id: 'pal', name: 'Philippine Airlines', aliases: ['pal'], categoryBucket: 'travel', categoryLabel: 'Travel', domain: 'philippineairlines.com', brandId: 'pal'},
  {id: 'airasia', name: 'AirAsia', aliases: ['air asia'], categoryBucket: 'travel', categoryLabel: 'Travel', domain: 'airasia.com', brandId: 'airasia'},
  {id: 'agoda', name: 'Agoda', aliases: [], categoryBucket: 'travel', categoryLabel: 'Travel', domain: 'agoda.com', brandId: 'agoda'},
  {id: 'booking', name: 'Booking.com', aliases: ['booking'], categoryBucket: 'travel', categoryLabel: 'Travel', domain: 'booking.com', brandId: 'booking'},
  {id: 'airbnb', name: 'Airbnb', aliases: [], categoryBucket: 'travel', categoryLabel: 'Travel', domain: 'airbnb.com', brandId: 'airbnb'},
  {id: 'klook', name: 'Klook', aliases: [], categoryBucket: 'travel', categoryLabel: 'Travel', domain: 'klook.com', brandId: 'klook'},
  {id: 'uber', name: 'Uber', aliases: ['uber eats'], categoryBucket: 'rides', categoryLabel: 'Rides', domain: 'uber.com', brandId: 'uber'},

  // --- PH Banks, Wallets & Insurance (logo resolution & autocomplete) ---
  {id: 'gcash', name: 'GCash', aliases: ['g-cash'], categoryBucket: 'bank_fees', categoryLabel: 'Bank Fees', domain: 'gcash.com', brandId: 'gcash'},
  {id: 'maya', name: 'Maya', aliases: ['paymaya'], categoryBucket: 'bank_fees', categoryLabel: 'Bank Fees', domain: 'maya.ph', brandId: 'maya'},
  {id: 'gotyme', name: 'GoTyme Bank', aliases: ['gotyme'], categoryBucket: 'bank_fees', categoryLabel: 'Bank Fees', domain: 'gotyme.com.ph', brandId: 'gotyme'},
  {id: 'bpi', name: 'BPI', aliases: ['bank of the philippine islands'], categoryBucket: 'bank_fees', categoryLabel: 'Bank Fees', domain: 'bpi.com.ph', brandId: 'bpi'},
  {id: 'bdo', name: 'BDO', aliases: ['bdo unibank'], categoryBucket: 'bank_fees', categoryLabel: 'Bank Fees', domain: 'bdo.com.ph', brandId: 'bdo'},
  {id: 'unionbank', name: 'UnionBank', aliases: ['ubp'], categoryBucket: 'bank_fees', categoryLabel: 'Bank Fees', domain: 'unionbankph.com', brandId: 'unionbank'},
  {id: 'metrobank', name: 'Metrobank', aliases: [], categoryBucket: 'bank_fees', categoryLabel: 'Bank Fees', domain: 'metrobank.com.ph', brandId: 'metrobank'},
  {id: 'maribank', name: 'MariBank', aliases: ['seabank', 'sea bank', 'maribank', 'mari bank'], categoryBucket: 'bank_fees', categoryLabel: 'Bank Fees', domain: 'maribank.ph', brandId: 'maribank'},
  {id: 'wise', name: 'Wise', aliases: ['transferwise'], categoryBucket: 'bank_fees', categoryLabel: 'Bank Fees', domain: 'wise.com', brandId: 'wise'},
  {id: 'paypal', name: 'PayPal', aliases: [], categoryBucket: 'bank_fees', categoryLabel: 'Bank Fees', domain: 'paypal.com', brandId: 'paypal'},
  {id: 'payoneer', name: 'Payoneer', aliases: [], categoryBucket: 'bank_fees', categoryLabel: 'Bank Fees', domain: 'payoneer.com', brandId: 'payoneer'},
  {id: 'stripe', name: 'Stripe', aliases: [], categoryBucket: 'bank_fees', categoryLabel: 'Bank Fees', domain: 'stripe.com', brandId: 'stripe'},
  {id: 'deel', name: 'Deel', aliases: [], categoryBucket: 'bank_fees', categoryLabel: 'Bank Fees', domain: 'deel.com', brandId: 'deel'},
  {id: 'oona', name: 'Oona Insurance', aliases: ['oona', 'mapfre'], categoryBucket: 'insurance', categoryLabel: 'Insurance', domain: 'myoona.ph', brandId: 'oona'},
  {id: 'aia', name: 'AIA Philippines', aliases: ['aia', 'philam', 'philam life'], categoryBucket: 'insurance', categoryLabel: 'Insurance', domain: 'aia.com.ph', brandId: 'aia'},
  {id: 'inlife', name: 'InLife', aliases: ['inlife', 'insular life'], categoryBucket: 'insurance', categoryLabel: 'Insurance', domain: 'insularlife.com.ph', brandId: 'inlife'},
  {id: 'sunlife', name: 'Sun Life', aliases: ['sunlife'], categoryBucket: 'insurance', categoryLabel: 'Insurance', domain: 'sunlife.com.ph', brandId: 'sunlife'},
  {id: 'prulife', name: 'Pru Life UK', aliases: ['pru life', 'prulife'], categoryBucket: 'insurance', categoryLabel: 'Insurance', domain: 'prulifeuk.com.ph', brandId: 'prulife'},
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const TERM_REGEX_CACHE = new Map<string, RegExp>();

export function termMatchesText(haystack: string, term: string): boolean {
  const cleanTerm = term.trim().toLowerCase();
  if (!cleanTerm) return false;
  // Fast substring pre-check avoids regex overhead for 99%+ of dictionary terms
  const lowerHaystack = haystack.toLowerCase();
  if (!lowerHaystack.includes(cleanTerm)) return false;

  let re = TERM_REGEX_CACHE.get(cleanTerm);
  if (!re) {
    const escaped = escapeRegExp(cleanTerm);
    // Enforce strict word boundaries around alphanumeric edges so short tokens ("sb", "pal", "ac", "vp")
    // never false-match inside unrelated words ("husband", "palengke", "snack").
    const startsAlnum = /^[a-z0-9]/.test(cleanTerm);
    const endsAlnum = /[a-z0-9]$/.test(cleanTerm);
    const left = startsAlnum ? '(?:^|[^a-z0-9])' : '';
    const right = endsAlnum ? '(?:$|[^a-z0-9])' : '';
    re = new RegExp(`${left}${escaped}${right}`);
    TERM_REGEX_CACHE.set(cleanTerm, re);
  }
  return re.test(lowerHaystack);
}

interface CompiledCatalogTerm {
  term: string;
  entry: MerchantCatalogEntry;
}

const COMPILED_CATALOG_TERMS: CompiledCatalogTerm[] = (() => {
  const list: CompiledCatalogTerm[] = [];
  for (const entry of MERCHANT_CATALOG) {
    const terms = new Set<string>([entry.name.toLowerCase(), ...entry.aliases.map((a) => a.toLowerCase())]);
    for (const term of terms) {
      if (term.trim().length >= 2) {
        list.push({term: term.trim(), entry});
      }
    }
  }
  // Longest phrase first so "GrabFood" beats "Grab" and "SM Supermarket" beats "SM"
  list.sort((a, b) => b.term.length - a.term.length);
  return list;
})();

export function resolveCatalogMerchant(text?: string | null): MerchantCatalogEntry | null {
  const clean = (text ?? '').trim().toLowerCase();
  if (!clean) return null;
  for (const item of COMPILED_CATALOG_TERMS) {
    // Avoid matching bank names on generic wallet references unless text is short or exact
    if (termMatchesText(clean, item.term)) {
      return item.entry;
    }
  }
  return null;
}

export interface MerchantFragmentMatch {
  fragment: string;
  startIndex: number;
  endIndex: number;
}

const NON_MERCHANT_WORDS = new Set([
  'php', 'usd', 'thb', 'baht', 'jpy', 'yen', 'sgd', 'krw', 'won', 'eur', 'gbp', 'hkd', 'twd',
  'vnd', 'myr', 'idr', 'aud', 'cad', 'cny', 'chf', 'inr', 'aed', 'sar', 'pesos', 'peso',
  'dollars', 'dollar', 'euros', 'euro', 'pounds', 'pound',
  'today', 'yesterday', 'transfer', 'from', 'to', 'at', 'on', 'via', 'using', 'for', 'last',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'mon', 'tue', 'tues', 'wed', 'thu', 'thurs', 'fri', 'sat', 'sun',
]);

function isAmountOrMathToken(token: string): boolean {
  const stripped = token.replace(/^[+-]/, '').replace(/^[₱$€£¥₩฿₫₹]+/, '');
  if (!stripped) return true;
  if (/^\d{4}-\d{2}-\d{2}$/.test(stripped)) return true;
  if (/^#/.test(token)) return true;
  // Pure numeric / math expression token (allow "711", "7-11", "24" when followed by letters, reject pure numbers/math)
  if (/^[\d.,km+\-*/×÷−()]+$/i.test(stripped) && /\d/.test(stripped)) {
    // Special case: "711" or "7-11" as a standalone merchant query when there's already another amount earlier
    return true;
  }
  return false;
}

/**
 * Extracts the merchant/description fragment and its character span from a Quick Entry string,
 * preserving numbers, inline math expressions, currency tokens, dates, hashtags, and wallet tokens.
 */
export function extractMerchantFragment(
  rawInput: string,
  accountTokens: string[] = []
): MerchantFragmentMatch | null {
  if (!rawInput.trim()) return null;
  const accountSet = new Set(
    accountTokens.map((t) => t.trim().toLowerCase()).filter((t) => t.length >= 2)
  );

  // Tokenize preserving exact character offsets
  const tokenRegex = /\S+/g;
  const tokens: {raw: string; lower: string; start: number; end: number}[] = [];
  let m: RegExpExecArray | null;
  while ((m = tokenRegex.exec(rawInput)) !== null) {
    tokens.push({
      raw: m[0],
      lower: m[0].toLowerCase(),
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  if (tokens.length === 0) return null;

  let sawNumericAmount = false;
  const merchantTokens: {raw: string; lower: string; start: number; end: number}[] = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    const cleanWord = tok.lower.replace(/^[^a-z0-9&'-]+|[^a-z0-9&'+-]+$/gi, '');

    // Allow "711" / "7-11" as a merchant token if an amount already appeared earlier
    const isSevenElevenAlias = (tok.lower === '711' || tok.lower === '7-11') && sawNumericAmount;

    if (!isSevenElevenAlias && isAmountOrMathToken(tok.raw)) {
      sawNumericAmount = true;
      continue;
    }
    if (NON_MERCHANT_WORDS.has(cleanWord)) {
      continue;
    }
    if (accountSet.has(cleanWord)) {
      continue;
    }
    merchantTokens.push(tok);
  }

  if (merchantTokens.length === 0) return null;

  // Use the last contiguous run of merchant tokens so we cleanly replace just the merchant phrase
  let runStartIdx = merchantTokens.length - 1;
  while (runStartIdx > 0) {
    const prev = merchantTokens[runStartIdx - 1];
    const curr = merchantTokens[runStartIdx];
    const between = rawInput.slice(prev.end, curr.start);
    if (/^\s+$/.test(between)) {
      runStartIdx -= 1;
    } else {
      break;
    }
  }

  const startIndex = merchantTokens[runStartIdx].start;
  const endIndex = merchantTokens[merchantTokens.length - 1].end;
  const fragment = rawInput.slice(startIndex, endIndex).trim();

  // Require at least 2 letters OR exact "711" / "7-11"
  const letterCount = (fragment.match(/[a-z]/gi) ?? []).length;
  if (letterCount < 2 && fragment !== '711' && fragment !== '7-11') {
    return null;
  }

  return {fragment, startIndex, endIndex};
}

/**
 * Replaces ONLY the extracted merchant fragment in `rawInput` with `canonicalName`,
 * keeping typed amounts, math expressions, currency tokens, dates, and wallet tokens intact.
 */
export function applyMerchantAutocomplete(
  rawInput: string,
  canonicalName: string,
  accountTokens: string[] = []
): string {
  const match = extractMerchantFragment(rawInput, accountTokens);
  if (!match) {
    const trimmed = rawInput.trim();
    return trimmed ? `${trimmed} ${canonicalName}` : canonicalName;
  }
  const before = rawInput.slice(0, match.startIndex);
  const after = rawInput.slice(match.endIndex);
  return `${before}${canonicalName}${after}`.replace(/\s{2,}/g, ' ').trim();
}

export interface AutocompleteSuggestion {
  merchant: string;
  source: 'history' | 'catalog';
  categoryId?: string;
  categoryName?: string;
  categoryIcon?: string;
  categoryColor?: BudgetCategory['color'];
  categoryBucket?: CategoryBucketKey;
  accountId?: string;
  brandId?: string;
  domain?: string;
  count: number;
  latestDate: string;
}

/**
 * Merges user history (ranked first by frequency + recency) with built-in MERCHANT_CATALOG
 * (prefix matches before substring/alias matches). Returns up to `limit` (default 4) suggestions.
 */
export function getMergedMerchantAutocomplete(params: {
  rawInput: string;
  type: TransactionType;
  transactions: (Partial<Pick<Transaction, 'categoryName'>> &
    Pick<
      Transaction,
      'type' | 'merchant' | 'categoryId' | 'accountId' | 'date' | 'isReconciliation'
    >)[];
  categories: BudgetCategory[];
  accountTokens?: string[];
  resolveCategoryForBucket?: (
    bucket: CategoryBucketKey,
    categories: BudgetCategory[],
    txType: TransactionType
  ) => BudgetCategory | undefined;
  limit?: number;
}): AutocompleteSuggestion[] {
  const {
    rawInput,
    type,
    transactions,
    categories,
    accountTokens = [],
    resolveCategoryForBucket,
    limit = 4,
  } = params;

  if (type === 'transfer') return [];
  const extracted = extractMerchantFragment(rawInput, accountTokens);
  if (!extracted) return [];

  const q = extracted.fragment.toLowerCase();
  const qCompact = q.replace(/[\s'-]+/g, '');
  const catById = new Map(categories.map((c) => [c.id, c]));

  // 1. User History matches (highest priority)
  interface HistoryAcc {
    merchant: string;
    count: number;
    latestDate: string;
    catCounts: Map<string, {count: number; categoryName?: string; latestDate: string}>;
    accCounts: Map<string, {count: number; latestDate: string}>;
  }
  const historyMap = new Map<string, HistoryAcc>();

  for (const tx of transactions) {
    if (tx.isReconciliation || tx.type !== type) continue;
    const rawName = tx.merchant?.trim();
    if (!rawName) continue;
    const lower = rawName.toLowerCase();
    const compact = lower.replace(/[\s'-]+/g, '');
    if (lower === q) continue;
    if (!lower.includes(q) && !compact.includes(qCompact)) continue;

    let acc = historyMap.get(lower);
    if (!acc) {
      acc = {
        merchant: rawName,
        count: 0,
        latestDate: tx.date,
        catCounts: new Map(),
        accCounts: new Map(),
      };
      historyMap.set(lower, acc);
    }
    acc.count += 1;
    if (tx.date >= acc.latestDate) {
      acc.latestDate = tx.date;
      acc.merchant = rawName;
    }
    if (tx.categoryId) {
      const prev = acc.catCounts.get(tx.categoryId);
      acc.catCounts.set(tx.categoryId, {
        count: (prev?.count ?? 0) + 1,
        categoryName: tx.categoryName ?? prev?.categoryName,
        latestDate: !prev || tx.date >= prev.latestDate ? tx.date : prev.latestDate,
      });
    }
    if (tx.accountId) {
      const prev = acc.accCounts.get(tx.accountId);
      acc.accCounts.set(tx.accountId, {
        count: (prev?.count ?? 0) + 1,
        latestDate: !prev || tx.date >= prev.latestDate ? tx.date : prev.latestDate,
      });
    }
  }

  const historySuggestions: (AutocompleteSuggestion & {prefixScore: number})[] = [];
  for (const acc of historyMap.values()) {
    let bestCatId: string | undefined;
    let bestCatName: string | undefined;
    let bestCatScore = -1;
    let bestCatDate = '';
    for (const [cid, info] of acc.catCounts.entries()) {
      if (info.count > bestCatScore || (info.count === bestCatScore && info.latestDate > bestCatDate)) {
        bestCatScore = info.count;
        bestCatDate = info.latestDate;
        bestCatId = cid;
        bestCatName = info.categoryName;
      }
    }

    let bestAccId: string | undefined;
    let bestAccScore = -1;
    let bestAccDate = '';
    for (const [aid, info] of acc.accCounts.entries()) {
      if (info.count > bestAccScore || (info.count === bestAccScore && info.latestDate > bestAccDate)) {
        bestAccScore = info.count;
        bestAccDate = info.latestDate;
        bestAccId = aid;
      }
    }

    const catObj = bestCatId ? catById.get(bestCatId) : undefined;
    const catalogMatch = resolveCatalogMerchant(acc.merchant);
    const lower = acc.merchant.toLowerCase();
    historySuggestions.push({
      merchant: acc.merchant,
      source: 'history',
      categoryId: catObj?.id ?? bestCatId,
      categoryName: catObj?.name ?? bestCatName ?? catalogMatch?.categoryLabel,
      categoryIcon: catObj?.icon,
      categoryColor: catObj?.color,
      accountId: bestAccId,
      brandId: catalogMatch?.brandId,
      domain: catalogMatch?.domain,
      count: acc.count,
      latestDate: acc.latestDate,
      prefixScore: lower.startsWith(q) ? 1 : 0,
    });
  }

  historySuggestions.sort(
    (a, b) =>
      b.prefixScore - a.prefixScore ||
      b.count - a.count ||
      b.latestDate.localeCompare(a.latestDate) ||
      a.merchant.localeCompare(b.merchant)
  );

  // 2. Built-in Catalog matches (prefix on name/alias before substring)
  const seenLower = new Set<string>(historySuggestions.map((h) => h.merchant.toLowerCase()));
  const catalogSuggestions: (AutocompleteSuggestion & {rank: number})[] = [];

  for (const entry of MERCHANT_CATALOG) {
    if (entry.type && entry.type !== type) continue;
    if (type === 'income' && !entry.type) continue;
    const nameLower = entry.name.toLowerCase();
    if (seenLower.has(nameLower)) continue;
    if (nameLower === q) continue; // Already fully typed exact canonical name

    const nameCompact = nameLower.replace(/[\s'-]+/g, '');
    const aliasesLower = entry.aliases.map((a) => a.toLowerCase());
    const aliasesCompact = aliasesLower.map((a) => a.replace(/[\s'-]+/g, ''));

    let rank = 99;
    if (nameLower.startsWith(q) || nameCompact.startsWith(qCompact)) {
      rank = 0;
    } else if (aliasesLower.some((a) => a === q) || aliasesCompact.some((a) => a === qCompact)) {
      rank = 1;
    } else if (
      aliasesLower.some((a) => a.startsWith(q)) ||
      aliasesCompact.some((a) => a.startsWith(qCompact))
    ) {
      rank = 2;
    } else if (
      q.length >= 3 &&
      (nameLower.includes(q) ||
        nameCompact.includes(qCompact) ||
        aliasesLower.some((a) => a.includes(q)))
    ) {
      rank = 3;
    }

    if (rank === 99) continue;

    const resolvedCat = resolveCategoryForBucket
      ? resolveCategoryForBucket(entry.categoryBucket, categories, type)
      : undefined;

    catalogSuggestions.push({
      merchant: entry.name,
      source: 'catalog',
      categoryId: resolvedCat?.id,
      categoryName: resolvedCat?.name ?? entry.categoryLabel,
      categoryIcon: resolvedCat?.icon,
      categoryColor: resolvedCat?.color,
      categoryBucket: entry.categoryBucket,
      brandId: entry.brandId,
      domain: entry.domain,
      count: 0,
      latestDate: '',
      rank,
    });
  }

  catalogSuggestions.sort((a, b) => a.rank - b.rank || a.merchant.localeCompare(b.merchant));

  const merged: AutocompleteSuggestion[] = [];
  for (const item of historySuggestions) {
    if (merged.length >= limit) break;
    const {prefixScore: _omit, ...rest} = item;
    merged.push(rest);
  }
  for (const item of catalogSuggestions) {
    if (merged.length >= limit) break;
    const {rank: _omit, ...rest} = item;
    merged.push(rest);
  }

  return merged;
}
