import type { PlanCategory } from '../../services/planService';

/** Ilustración de cada categoría. */
export const PLAN_SCENES: Record<PlanCategory, number> = {
  food: require('../../assets/images/plan-food.webp'),
  study: require('../../assets/images/plan-study.webp'),
  sport: require('../../assets/images/plan-sport.webp'),
  party: require('../../assets/images/plan-party.webp'),
  outing: require('../../assets/images/plan-outing.webp'),
  other: require('../../assets/images/plan-other.webp'),
};
