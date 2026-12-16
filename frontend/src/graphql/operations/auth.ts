import { gql, type TypedDocumentNode } from '@apollo/client';
import type { AuthUser } from '../../types';

const USER_FIELDS = gql`
  fragment AuthUserFields on User {
    id
    email
    firstName
    lastName
    role {
      code
    }
  }
`;

export interface MeQuery {
  me: AuthUser | null;
}

/** The logged-in user, used to restore the session on page load. FR-MEM-02 */
export const ME_QUERY: TypedDocumentNode<MeQuery> = gql`
  ${USER_FIELDS}
  query Me {
    me {
      ...AuthUserFields
    }
  }
`;

export interface LoginMutation {
  login: { token: string; expiresAt: string; user: AuthUser };
}

export interface LoginVariables {
  input: { email: string; password: string };
}

/** FR-MEM-01 */
export const LOGIN_MUTATION: TypedDocumentNode<LoginMutation, LoginVariables> = gql`
  ${USER_FIELDS}
  mutation Login($input: LoginInput!) {
    login(input: $input) {
      token
      expiresAt
      user {
        ...AuthUserFields
      }
    }
  }
`;

export interface RegisterVariables {
  input: {
    email: string;
    password: string;
    firstName: string;
    lastName?: string;
    phoneCode?: string;
    phone?: string;
  };
}

/** Sign-up, then logged in (if storeConfig.allowRegistration). FR-MEM-01, Q-05 */
export const REGISTER_MUTATION: TypedDocumentNode<
  { register: LoginMutation['login'] },
  RegisterVariables
> = gql`
  ${USER_FIELDS}
  mutation Register($input: RegisterInput!) {
    register(input: $input) {
      token
      expiresAt
      user {
        ...AuthUserFields
      }
    }
  }
`;

export const LOGOUT_MUTATION: TypedDocumentNode<{ logout: boolean }> = gql`
  mutation Logout {
    logout
  }
`;
