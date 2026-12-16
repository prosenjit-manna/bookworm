import { gql, type TypedDocumentNode } from '@apollo/client';

export interface HealthQuery {
  health: { status: string; database: boolean; time: string };
}

/** Liveness check; used to confirm the client reaches the API. */
export const HEALTH_QUERY: TypedDocumentNode<HealthQuery> = gql`
  query Health {
    health {
      status
      database
      time
    }
  }
`;
