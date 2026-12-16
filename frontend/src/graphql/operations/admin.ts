import { gql, type TypedDocumentNode } from '@apollo/client';
import type { AuthUser } from '../../types';

/** Raw `adminConsole` result. */
export interface AdminConsoleQuery {
  adminConsole: { storeName: string; lowStockThreshold: number; admin: AuthUser };
}

/**
 * Admin Console start-up data. The server checks the role again (FR-ADM-01): a customer
 * token gets FORBIDDEN even if the browser thinks the user is an admin.
 */
export const ADMIN_CONSOLE_QUERY: TypedDocumentNode<AdminConsoleQuery> = gql`
  query AdminConsole {
    adminConsole {
      storeName
      lowStockThreshold
      admin {
        id
        email
        firstName
        lastName
        role {
          code
        }
      }
    }
  }
`;
