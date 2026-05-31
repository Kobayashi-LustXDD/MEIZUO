import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  jwtSecret: process.env.JWT_SECRET || 'meizuo-jwt-secret',
  jwtExpiresIn: '7d',
  databaseUrl: process.env.DATABASE_URL || '',
  defaultLLM: {
    provider: process.env.DEFAULT_LLM_PROVIDER || 'deepseek',
    model: process.env.DEFAULT_LLM_MODEL || 'deepseek-chat',
    baseUrl: process.env.DEFAULT_LLM_BASE_URL || 'https://api.deepseek.com/v1',
  },
};
