// API barrel — import everything from here
export { apiClient }          from './client';
export { AuthEndpoint, AppEndpoint, CustomerEndpoint, AdminEndpoint, UserEndpoint, ConversationEndpoint, ApiEndpoints } from './endpoints';
export * as AuthAPI           from './auth.api';
export * as AppAPI            from './app.api';
export * as CustomerAPI       from './customer.api';
export * as AdminAPI          from './admin.api';
export * as UserAPI           from './user.api';
export * as ConversationAPI   from './conversation.api';
export * as BroadcastAPI      from './broadcast.api';
export * from './broadcast.api';
export * as CompanyAPI        from './company.api';
export * from './company.api';

