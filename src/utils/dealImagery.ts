import heroDealsShowcase from '../assets/images/hero_deals_showcase_1797832564863.jpg';
import dealTechCreator from '../assets/images/deal_tech_creator_1797832565672.jpg';
import dealAmbassadorRewards from '../assets/images/deal_ambassador_rewards_1797832564871.jpg';
import dealFintechAccess from '../assets/images/deal_fintech_access_1797832565112.jpg';
import dealLifestylePopup from '../assets/images/deal_lifestyle_popup_1797832565052.jpg';

export const HERO_DEALS_IMAGE = heroDealsShowcase;

export function getCampaignImage(slug: string, category: string, index = 0): string {
  const s = slug.toLowerCase();
  const c = category.toLowerCase();
  if (s.includes('tech') || s.includes('creator') || c.includes('giveaway')) return dealTechCreator;
  if (s.includes('referral') || s.includes('ambassador') || s.includes('vip') || c.includes('referral')) {
    return dealAmbassadorRewards;
  }
  if (s.includes('fintech') || s.includes('waitlist') || c.includes('waitlist')) return dealFintechAccess;
  if (s.includes('pop-up') || s.includes('popup') || s.includes('survey') || c.includes('location')) {
    return dealLifestylePopup;
  }
  const pool = [dealTechCreator, dealAmbassadorRewards, dealFintechAccess, dealLifestylePopup];
  return pool[index % pool.length];
}
