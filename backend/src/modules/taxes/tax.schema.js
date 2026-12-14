import { z } from 'zod';
import { name, percent } from '../../utils/zodTypes.js';

export const taxCreateSchema = z.object({ name, rate: percent });
