export type PlanId = 'free' | 'starter' | 'pro' | 'studio' | 'enterprise';

export type ProjectStatus = 'draft' | 'in_production' | 'rendering' | 'completed' | 'archived' | 'suspended';
export type ProjectVisibility = 'private' | 'public';
export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:3';
export type VideoResolution = '480p' | '720p' | '1080p';
export type FormatType = 'short_video' | 'short_film' | 'episode' | 'feature_project';

export type AdminRole =
  | 'super_admin'
  | 'admin'
  | 'support_manager'
  | 'finance_manager'
  | 'technical_manager'
  | 'support_agent'
  | 'email_admin';

export interface AdminMember {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  permissions: string[];
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  bio?: string;
  planId: PlanId;
  creditsBalance: number;
  storageUsedBytes: number;
  accountStatus?: 'active' | 'suspended' | 'banned';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateAccount {
  uid: string;
  email: string;
  role: 'creator' | 'admin';
  subscriptionStatus: 'active' | 'trialing' | 'past_due' | 'cancelled';
  billingCycle: 'monthly' | 'yearly';
  emailVerifiedCustom?: boolean;
  marketingOptIn?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Project {
  id: string;
  ownerId: string;
  title: string;
  tagline?: string;
  prompt: string;
  genre: string;
  visualStyle: string;
  aspectRatio: AspectRatio;
  resolution: VideoResolution;
  formatType: FormatType;
  language: string;
  status: ProjectStatus;
  visibility: ProjectVisibility;
  posterUrl?: string;
  finalVideoUrl?: string;
  estimatedDurationSec?: number;
  synopsis?: string;
  theme?: string;
  conflict?: string;
  actsSummary?: string;
  posterPrompt?: string;
  deletedAt?: string | null;
  likesCount?: number;
  viewsCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScriptDoc {
  id: string;
  projectId: string;
  ownerId: string;
  logline: string;
  synopsis: string;
  actsCount: number;
  screenplayText: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CharacterDoc {
  id: string;
  projectId: string;
  ownerId: string;
  name: string;
  role: string;
  ageDescription?: string;
  appearance: string;
  hairAndClothing?: string;
  personality?: string;
  biography?: string;
  voiceProfile?: string;
  voiceName: string;
  accent?: string;
  colorPalette?: string;
  identityPrompt: string;
  referenceImageUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SceneStatus = 'planned' | 'storyboarded' | 'generating' | 'completed' | 'failed';

export interface SceneDoc {
  id: string;
  projectId: string;
  ownerId: string;
  orderIndex: number;
  title: string;
  location?: string;
  charactersSummary?: string;
  lighting?: string;
  mood?: string;
  cameraAngle?: string;
  cameraMovement?: string;
  shotType?: string;
  dialogue?: string;
  action?: string;
  durationSec: number;
  visualPrompt: string;
  audioRequirements?: string;
  storyboardImageUrl?: string;
  videoUrl?: string;
  voiceAudioUrl?: string;
  status: SceneStatus;
  approved: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TimelineClip {
  id: string;
  sceneId?: string;
  type: 'video' | 'image';
  label: string;
  url: string;
  durationSec: number;
  trimStartSec: number;
  volume: number;
  transition: 'none' | 'fade';
  brightness: number;
  contrast: number;
  saturation: number;
  textOverlay?: string;
}

export interface SubtitleCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
  translatedText?: string;
  language?: string;
}

export interface TimelineDoc {
  projectId: string;
  ownerId: string;
  clips: TimelineClip[];
  subtitles: SubtitleCue[];
  musicUrl?: string;
  musicTitle?: string;
  sfxUrl?: string;
  sfxTitle?: string;
  exportFormat?: 'mp4' | 'webm';
  exportResolution?: VideoResolution;
  burnSubtitles?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type JobStatus = 'pending' | 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
export type JobType =
  | 'concept'
  | 'script'
  | 'character_image'
  | 'storyboard_image'
  | 'video'
  | 'voice'
  | 'music'
  | 'sfx'
  | 'render'
  | 'trailer';

export interface GenerationJob {
  id: string;
  ownerId: string;
  projectId?: string;
  sceneId?: string;
  type: JobType;
  provider: string;
  model: string;
  providerJobId?: string;
  status: JobStatus;
  creditsReserved: number;
  creditsCharged: number;
  outputUrl?: string;
  errorMessage?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MediaAsset {
  id: string;
  ownerId: string;
  projectId?: string;
  kind: 'image' | 'video' | 'audio' | 'render';
  title: string;
  mimeType: string;
  url: string;
  sizeBytes: number;
  durationSec?: number;
  createdAt?: unknown;
}

export interface CreditTransaction {
  id: string;
  userId: string;
  type: 'grant' | 'reserve' | 'deduct' | 'refund' | 'subscription';
  amount: number;
  balanceAfter: number;
  description: string;
  jobId?: string;
  createdAt?: unknown;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  category: 'script' | 'video' | 'render' | 'credits' | 'community' | 'system' | 'ads' | 'email';
  read: boolean;
  projectId?: string;
  createdAt?: unknown;
}

export interface PublicMovie {
  id: string;
  projectId: string;
  ownerId: string;
  creatorName: string;
  title: string;
  tagline?: string;
  synopsis?: string;
  genre: string;
  visualStyle?: string;
  aspectRatio?: string;
  posterUrl?: string;
  videoUrl?: string;
  durationSec?: number;
  likesCount: number;
  commentsCount: number;
  isDemo?: boolean;
  publishedAt?: unknown;
}

export interface MovieComment {
  id: string;
  movieId: string;
  authorId: string;
  authorName: string;
  text: string;
  createdAt?: unknown;
}

export interface SupportTicket {
  id: string;
  userId: string;
  subject: string;
  category: string;
  message: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  assignedTo?: string;
  status: 'open' | 'in_progress' | 'resolved';
  adminReply?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContentReport {
  id: string;
  reporterId: string;
  movieId: string;
  reason: string;
  details?: string;
  status: 'pending' | 'reviewed' | 'dismissed';
  createdAt?: unknown;
}

export interface AdminAuditLog {
  id: string;
  actorId: string;
  action: string;
  targetId: string;
  details: string;
  createdAt?: unknown;
}

// Advertising System Types
export type AdPlacementId =
  | 'top_header'
  | 'homepage_hero'
  | 'homepage_banner'
  | 'left_sidebar'
  | 'right_sidebar'
  | 'middle_content'
  | 'category_page'
  | 'search_results'
  | 'footer_banner'
  | 'popup'
  | 'floating'
  | 'video_ad'
  | 'mobile_top'
  | 'mobile_bottom'
  | 'mobile_in_feed'
  | 'mobile_fullscreen';

export type AdPricingModel = 'daily' | 'weekly' | 'monthly' | 'cpm';

export type AdCampaignStatus =
  | 'draft'
  | 'pending_payment'
  | 'paid'
  | 'pending_approval'
  | 'approved'
  | 'scheduled'
  | 'active'
  | 'paused'
  | 'rejected'
  | 'completed'
  | 'expired'
  | 'cancelled'
  | 'refunded';

export interface AdPlacementPricing {
  id: AdPlacementId;
  name: string;
  surface: 'website' | 'mobile';
  description: string;
  dailyUsd: number;
  weeklyUsd: number;
  monthlyUsd: number;
  cpmUsd: number;
  recommendedDimensions: string;
  enabled: boolean;
}

export interface AdvertiserProfile {
  uid: string;
  companyName: string;
  contactEmail: string;
  contactPhone?: string;
  websiteUrl?: string;
  logoUrl?: string;
  verified?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdCampaign {
  id: string;
  ownerId: string;
  advertiserName: string;
  title: string;
  description?: string;
  placementId: AdPlacementId;
  mediaType: 'image' | 'gif' | 'video';
  mediaUrl: string;
  targetUrl: string;
  pricingModel: AdPricingModel;
  durationUnits: number; // days, weeks, months, or thousands of impressions for CPM
  cpmLimitImpressions?: number;
  budgetUsd: number;
  currency: 'USD' | 'ETB';
  amountCharged: number;
  couponCode?: string;
  paymentMethod: 'paypal' | 'stripe' | 'telebirr' | 'cbe_birr' | 'bank_transfer' | 'admin_direct';
  paymentReference?: string;
  paymentVerified: boolean;
  status: AdCampaignStatus;
  rotationMode: 'equal' | 'priority' | 'weighted';
  priorityWeight: number;
  frequencyCapPerSession: number;
  targetDevices: ('desktop' | 'tablet' | 'mobile')[];
  impressions: number;
  clicks: number;
  videoViews: number;
  videoCompletions: number;
  startDate: string;
  endDate: string;
  rejectionReason?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdOrder {
  id: string;
  campaignId: string;
  ownerId: string;
  advertiserName: string;
  placementId: AdPlacementId;
  pricingModel: AdPricingModel;
  subtotalUsd: number;
  taxUsd: number;
  discountUsd: number;
  totalUsd: number;
  currency: 'USD' | 'ETB';
  totalInCurrency: number;
  paymentMethod: string;
  paymentReference?: string;
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  invoiceNumber: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdCoupon {
  id: string;
  code: string;
  discountPercent: number;
  active: boolean;
  maxUses: number;
  usedCount: number;
  expiresAt?: string;
  createdAt?: unknown;
}

// SEO & ASO Types
export interface SeoConfig {
  id: string;
  ownerId: string;
  targetName: string;
  category: string;
  urlSlug: string;
  metaTitle: string;
  metaDescription: string;
  canonicalUrl: string;
  focusKeywords: string[];
  schemaJsonLd?: string;
  robotsIndex: boolean;
  ogTitle?: string;
  ogDescription?: string;
  asoAppTitle?: string;
  asoShortDescription?: string;
  asoKeywords?: string;
  updatedAt?: unknown;
  createdAt?: unknown;
}

export interface SeoAuditReport {
  id: string;
  ownerId: string;
  url: string;
  reachable: boolean;
  httpsEnabled: boolean;
  statusCode: number;
  title?: string;
  titleLength: number;
  metaDescription?: string;
  descriptionLength: number;
  h1Count: number;
  hasCanonical: boolean;
  hasViewport: boolean;
  hasOpenGraph: boolean;
  hasJsonLd: boolean;
  imagesWithoutAlt: number;
  totalImages: number;
  responseTimeMs: number;
  issues: string[];
  createdAt?: unknown;
}

// Email Management Types
export interface EmailTemplate {
  id: string;
  name: string;
  category: 'account' | 'business' | 'admin' | 'marketing';
  subject: string;
  htmlBody: string;
  textBody: string;
  active: boolean;
  updatedAt?: unknown;
  createdAt?: unknown;
}

export interface EmailCampaign {
  id: string;
  name: string;
  templateId: string;
  subject: string;
  bodyHtml: string;
  status: 'draft' | 'scheduled' | 'sending' | 'completed' | 'paused';
  recipientCount: number;
  acceptedCount: number;
  failedCount: number;
  scheduledFor?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EmailSubscriber {
  id: string;
  userId?: string;
  email: string;
  displayName: string;
  consentMarketing: boolean;
  unsubscribed: boolean;
  emailVerified: boolean;
  updatedAt?: unknown;
  createdAt?: unknown;
}

export interface EmailDeliveryLog {
  id: string;
  recipientEmail: string;
  templateId?: string;
  subject: string;
  provider: string;
  status: 'accepted' | 'failed' | 'bounced';
  providerMessageId?: string;
  errorMessage?: string;
  createdAt?: unknown;
}

// Multi-Device App Download Releases
export type AppPlatform = 'android' | 'ios' | 'windows' | 'macos' | 'linux' | 'chromebook';

export interface AppRelease {
  id: string;
  platform: AppPlatform;
  packageFormat: string;
  version: string;
  channel: 'stable' | 'beta';
  fileName?: string;
  downloadUrl?: string;
  storeUrl?: string;
  testFlightUrl?: string;
  fileSizeBytes: number;
  sha256Checksum?: string;
  minOsVersion: string;
  releaseNotes: string;
  permissionsSummary?: string;
  isLatest: boolean;
  isRecommended: boolean;
  published: boolean;
  downloadCount: number;
  releaseDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

// Platform System Settings (stored in systemSettings/main)
export interface SystemSettings {
  id: string;
  platformName: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  maintenanceMode: boolean;
  allowPublicRegistration: boolean;
  freeTrialCredits: number;
  dailyJobLimitPerUser: number;
  monthlyCreditCapPerUser: number;
  aiRequestTimeoutMs: number;
  fallbackTextModel: string;
  defaultCurrency: 'USD' | 'ETB';
  etbPerUsdRate: number;
  adTaxPercent: number;
  adPlatformCommissionPercent: number;
  adRotationDefault: 'equal' | 'priority' | 'weighted';
  adsenseClientId?: string;
  admobAppId?: string;
  enableExternalAds: boolean;
  smtpProvider: 'gmail' | 'brevo' | 'sendgrid' | 'mailgun' | 'ses' | 'resend' | 'custom';
  smtpFromName: string;
  smtpFromEmail: string;
  smtpReplyTo: string;
  adminSessionTimeoutMinutes: number;
  updatedAt?: unknown;
}

export interface SystemCapabilities {
  geminiConfigured: boolean;
  ffmpegAvailable: boolean;
  stripeConfigured: boolean;
  paypalConfigured: boolean;
  smtpConfigured: boolean;
  adsenseConfigured: boolean;
  pagespeedConfigured: boolean;
  adminPasscodeEnvConfigured: boolean;
  totpConfigured: boolean;
  models: {
    text: string;
    image: string;
    imageHigh: string;
    video: string;
    tts: string;
    ttsDialogue: string;
    music: string;
    transcribe: string;
  };
}
