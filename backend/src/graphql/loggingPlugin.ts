// Adds the GraphQL operation name and any error codes to the request log line (T-4.7).

import type { ApolloServerPlugin } from '@apollo/server';
import type { GraphQLContext } from './context.js';

export const loggingPlugin: ApolloServerPlugin<GraphQLContext> = {
  async requestDidStart({ request, contextValue }) {
    contextValue.logFields.operation = request.operationName ?? undefined;
    return {
      async didResolveOperation({ operation, operationName }) {
        contextValue.logFields.operation =
          operationName ?? `${operation?.operation ?? 'operation'} (anonymous)`;
      },
      async willSendResponse({ response }) {
        if (response.body.kind !== 'single') return;
        const codes = response.body.singleResult.errors?.map(
          (e) => e.extensions?.code ?? 'UNKNOWN',
        );
        if (codes?.length) contextValue.logFields.errors = [...new Set(codes)];
      },
    };
  },
};
