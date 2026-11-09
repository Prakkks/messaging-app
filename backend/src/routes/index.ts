import { Router } from 'express';
import type { Router as ExpressRouter } from 'express';
import { healthRouter } from '../modules/health/index.js';
import { authRouter }   from '../modules/auth/auth.routes.js';
import { customerRouter } from '../modules/customer/customer.routes.js';
import { adminRouter }    from '../modules/admin/admin.routes.js';
import { userRouter }     from '../modules/user/user.routes.js';
import { appRouter }      from '../modules/app/app.routes.js';
import { conversationRouter } from '../modules/conversation/conversation.routes.js';
import { mediaRouter } from '../modules/media/media.routes.js';
import { broadcastRouter } from '../modules/broadcast/broadcast.routes.js';
import { notificationRouter } from '../modules/notification/notification.routes.js';

export const apiRouter: ExpressRouter = Router();

apiRouter.use('/health',        healthRouter);
apiRouter.use('/auth',          authRouter);
apiRouter.use('/customers',     customerRouter);
apiRouter.use('/admins',        adminRouter);
apiRouter.use('/users',         userRouter);
apiRouter.use('/app',           appRouter);
apiRouter.use('/company',       appRouter);
apiRouter.use('/conversations', conversationRouter);
apiRouter.use('/media',         mediaRouter);
apiRouter.use('/broadcasts',    broadcastRouter);
apiRouter.use('/notifications', notificationRouter);
