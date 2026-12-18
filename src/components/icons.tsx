import React from 'react';
import {
  AirplaneTilt,
  Archive as PhArchive,
  ArrowCounterClockwise,
  ArrowDown as PhArrowDown,
  ArrowDownLeft as PhArrowDownLeft,
  ArrowLeft as PhArrowLeft,
  ArrowRight as PhArrowRight,
  ArrowsClockwise,
  ArrowsDownUp,
  ArrowsLeftRight,
  ArrowUp as PhArrowUp,
  ArrowUpRight as PhArrowUpRight,
  Baby as PhBaby,
  Bank,
  Barbell,
  Bell as PhBell,
  BellRinging as PhBellRinging,
  BellSlash as PhBellSlash,
  BookOpen as PhBookOpen,
  Briefcase as PhBriefcase,
  Buildings,
  Bus as PhBus,
  CalendarBlank,
  Camera as PhCamera,
  Car as PhCar,
  CaretDown,
  CaretLeft,
  CaretRight,
  ChartBar,
  ChartPie,
  Check as PhCheck,
  CheckCircle,
  Clock as PhClock,
  Coffee as PhCoffee,
  Coins as PhCoins,
  Compass as PhCompass,
  Copy as PhCopy,
  CreditCard as PhCreditCard,
  CurrencyBtc,
  DeviceMobile,
  DeviceMobileSlash,
  DotsSixVertical,
  DotsThree,
  DotsThreeVertical,
  DownloadSimple,
  EnvelopeSimple,
  Eye as PhEye,
  EyeSlash,
  FileCode,
  FileCsv,
  FileText as PhFileText,
  FolderPlus as PhFolderPlus,
  ForkKnife,
  GameController,
  GasPump,
  GearSix,
  Gift as PhGift,
  GlobeHemisphereWest,
  GraduationCap as PhGraduationCap,
  Hash as PhHash,
  Heart as PhHeart,
  House,
  IconContext,
  Image as PhImage,
  type IconProps as PhIconProps,
  type IconWeight,
  Info as PhInfo,
  Keyboard as PhKeyboard,
  Lightning,
  List as PhList,
  ListBullets,
  LockSimple,
  MagnifyingGlass,
  Microphone,
  MicrophoneSlash,
  Money,
  Monitor as PhMonitor,
  Moon as PhMoon,
  MusicNotes,
  Note,
  PauseCircle as PhPauseCircle,
  PawPrint as PhPawPrint,
  PencilSimple,
  PaperPlaneTilt,
  PiggyBank as PhPiggyBank,
  Pill as PhPill,
  Pizza as PhPizza,
  Play as PhPlay,
  Plus as PhPlus,
  PlusSquare as PhPlusSquare,
  QrCode as PhQrCode,
  Question,
  Receipt as PhReceipt,
  Repeat as PhRepeat,
  Scales,
  Scissors as PhScissors,
  ShareNetwork,
  Shield as PhShield,
  ShieldCheck as PhShieldCheck,
  ShoppingBag as PhShoppingBag,
  ShoppingCart as PhShoppingCart,
  SignOut,
  SlidersHorizontal as PhSlidersHorizontal,
  Sparkle,
  SpinnerGap,
  SquaresFour,
  Stack,
  Stethoscope as PhStethoscope,
  Stop,
  Sun as PhSun,
  Tag as PhTag,
  Target as PhTarget,
  Television,
  Ticket as PhTicket,
  Trash,
  TrendDown,
  TrendUp,
  TShirt,
  UploadSimple,
  User as PhUser,
  Users as PhUsers,
  Vibrate as PhVibrate,
  Wallet as PhWallet,
  WarningCircle,
  WifiHigh,
  WifiSlash,
  Wrench as PhWrench,
  X as PhX,
} from '@phosphor-icons/react';

export {IconContext};
export type {IconWeight};

export type AppIconProps = Omit<PhIconProps, 'ref'>;
export type AppIcon = React.ComponentType<AppIconProps>;

// --- Data & Toolbar Icons ---
export const ArrowUpDown = ArrowsDownUp;
export const FileJson = FileCode;
export const FileSpreadsheet = FileCsv;
export const PieChart = ChartPie;
export const SlidersHorizontal = PhSlidersHorizontal;

// --- Phosphor icons: warm, expressive default UI, navigation & categories ---
export const AlertCircle = WarningCircle;
export const Archive = PhArchive;
export const ArrowDown = PhArrowDown;
export const ArrowDownLeft = PhArrowDownLeft;
export const ArrowLeft = PhArrowLeft;
export const ArrowLeftRight = ArrowsLeftRight;
export const ArrowRight = PhArrowRight;
export const ArrowUp = PhArrowUp;
export const ArrowUpRight = PhArrowUpRight;
export const Baby = PhBaby;
export const Banknote = Money;
export const BarChart3 = ChartBar;
export const Bell = PhBell;
export const BellOff = PhBellSlash;
export const BellRing = PhBellRinging;
export const Bitcoin = CurrencyBtc;
export const BookOpen = PhBookOpen;
export const Briefcase = PhBriefcase;
export const Building2 = Buildings;
export const Bus = PhBus;
export const Calendar = CalendarBlank;
export const CalendarIcon = CalendarBlank;
export const Camera = PhCamera;
export const Car = PhCar;
export const Check = PhCheck;
export const CheckCircle2 = CheckCircle;
export const ChevronDown = CaretDown;
export const ChevronLeft = CaretLeft;
export const ChevronRight = CaretRight;
export const Clock = PhClock;
export const Coffee = PhCoffee;
export const Coins = PhCoins;
export const Compass = PhCompass;
export const Copy = PhCopy;
export const CreditCard = PhCreditCard;
export const CreditCardIcon = PhCreditCard;
export const Download = DownloadSimple;
export const Dumbbell = Barbell;
export const Edit3 = PencilSimple;
export const Eye = PhEye;
export const EyeOff = EyeSlash;
export const FileText = PhFileText;
export const FolderPlus = PhFolderPlus;
export const Fuel = GasPump;
export const Gamepad2 = GameController;
export const Gift = PhGift;
export const Globe2 = GlobeHemisphereWest;
export const GraduationCap = PhGraduationCap;
export const GripVertical = DotsSixVertical;
export const HelpCircle = Question;
export const MoreHorizontal = DotsThree;
export const QrCode = PhQrCode;
export const Hash = PhHash;
export const Heart = PhHeart;
export const Home = House;
export const Image = PhImage;
export const Info = PhInfo;
export const Keyboard = PhKeyboard;
export const Landmark = Bank;
export const Layers = Stack;
export const LayoutGrid = SquaresFour;
export const List = ListBullets;
export const Loader2 = SpinnerGap;
export const Lock = LockSimple;
export const LogOut = SignOut;
export const Mail = EnvelopeSimple;
export const Menu = PhList;
export const Mic = Microphone;
export const MicOff = MicrophoneSlash;
export const Monitor = PhMonitor;
export const Moon = PhMoon;
export const MoreVertical = DotsThreeVertical;
export const Music = MusicNotes;
export const PauseCircle = PhPauseCircle;
export const PawPrint = PhPawPrint;
export const Pencil = PencilSimple;
export const PiggyBank = PhPiggyBank;
export const Pill = PhPill;
export const Pizza = PhPizza;
export const Plane = AirplaneTilt;
export const Play = PhPlay;
export const Plus = PhPlus;
export const PlusSquare = PhPlusSquare;
export const Receipt = PhReceipt;
export const RefreshCw = ArrowsClockwise;
export const Repeat = PhRepeat;
export const RotateCcw = ArrowCounterClockwise;
export const Scale = Scales;
export const Scissors = PhScissors;
export const Search = MagnifyingGlass;
export const Send = PaperPlaneTilt;
export const Settings = GearSix;
export const Share = ShareNetwork;
export const Shield = PhShield;
export const ShieldCheck = PhShieldCheck;
export const Shirt = TShirt;
export const ShoppingBag = PhShoppingBag;
export const ShoppingCart = PhShoppingCart;
export const Smartphone = DeviceMobile;
export const Sparkles = Sparkle;
export const Square = Stop;
export const Stethoscope = PhStethoscope;
export const StickyNote = Note;
export const Sun = PhSun;
export const Tag = PhTag;
export const Target = PhTarget;
export const Ticket = PhTicket;
export const Trash2 = Trash;
export const TrendingDown = TrendDown;
export const TrendingUp = TrendUp;
export const Tv = Television;
export const Upload = UploadSimple;
export const User = PhUser;
export const Users = PhUsers;
export const Utensils = ForkKnife;
export const Vibrate = PhVibrate;
export const VibrateOff = DeviceMobileSlash;
export const Wallet = PhWallet;
export const Wifi = WifiHigh;
export const WifiOff = WifiSlash;
export const Wrench = PhWrench;
export const X = PhX;
export const Zap = Lightning;
