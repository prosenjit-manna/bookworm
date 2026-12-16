import { useMutation, useQuery } from '@apollo/client/react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { BookCard } from '../components/book/BookCard';
import { AddressForm } from '../components/checkout/AddressForm';
import { PriceSummaryPanel } from '../components/checkout/PriceSummaryPanel';
import { Breadcrumb } from '../components/ui/Breadcrumb';
import { EmptyState } from '../components/ui/EmptyState';
import { QuantityStepper } from '../components/ui/QuantityStepper';
import { QueryFallback } from '../components/ui/QueryFallback';
import {
  ADDRESSES_QUERY,
  CHECKOUT_MUTATION,
  defaultAddress,
  evictOrderLists,
  toAddressInput,
} from '../graphql/operations/orders';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { usePayOrder } from '../hooks/usePayOrder';
import { useStoreConfig } from '../hooks/useStoreConfig';
import type { Address, CartLine, StoreConfig } from '../types';
import { apiErrorMessage } from '../utils/apiError';
import { routes } from '../utils/routes';
import { validateAddress, type AddressErrors } from '../utils/validation';

const blankAddress = (config: StoreConfig): Address => ({
  firstName: '',
  lastName: '',
  email: '',
  phoneCode: config.defaultPhoneCode,
  phone: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  pin: '',
  country: config.defaultCountry,
});

/**
 * Shopping cart + checkout (wireframe: cart-and-checkout.png).
 * FR-CRT-03, FR-ORD-02, FR-CHK-01..05
 */
export function CheckoutPage() {
  const { lines, loading, setQuantity, removeFromCart } = useCart();
  const { user } = useAuth();
  const config = useStoreConfig();
  const navigate = useNavigate();
  const emptyAddress = useMemo(() => blankAddress(config), [config]);
  // The saved address belongs to the logged-in user (BR-04); guests type theirs.
  const { data: addressData } = useQuery(ADDRESSES_QUERY, { skip: !user });
  const saved = user ? defaultAddress(addressData?.addresses) : null;
  const [checkout, { loading: placing }] = useMutation(CHECKOUT_MUTATION, {
    update: evictOrderLists,
  });
  const [payOrder, { loading: paying }] = usePayOrder();
  const [address, setAddress] = useState<Address>(emptyAddress);
  const [useSaved, setUseSaved] = useState(false);
  const [errors, setErrors] = useState<AddressErrors>({});
  const [message, setMessage] = useState<string | null>(null);

  const toggleSaved = (on: boolean) => {
    setUseSaved(on);
    setErrors({});
    setAddress(on && saved ? saved.address : emptyAddress);
  };

  const showMessage = (text: string | null) => {
    setMessage(text);
    if (text) document.getElementById('cart-message')?.scrollIntoView({ behavior: 'smooth' });
  };

  const changeCart = async (change: Promise<string | null>) => showMessage(await change);

  const pay = async () => {
    // Placing an order needs an account (BR-04): guests log in and come back here.
    if (!user) {
      void navigate(routes.login, { state: { from: routes.checkout } });
      return;
    }
    const found = validateAddress(address);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      document.getElementById('address-heading')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    let orderId: string;
    try {
      const { data } = await checkout({
        variables: {
          input: useSaved && saved ? { addressId: saved.id } : { address: toAddressInput(address) },
        },
      });
      if (!data) return;
      orderId = data.checkout.id;
    } catch (error) {
      showMessage(apiErrorMessage(error, 'Your order could not be placed.'));
      return;
    }
    if (!config.skipPayment) {
      void navigate(routes.payment(orderId));
      return;
    }
    // Payment is skipped for now (T-5.21): confirm the order and show the success page.
    try {
      await payOrder({ variables: { orderId } });
      void navigate(routes.confirmation(orderId));
    } catch {
      // The order is saved; the Payment page shows it and lets the user try again.
      void navigate(routes.payment(orderId));
    }
  };

  const renderLine = (line: CartLine) => (
    <BookCard
      key={line.book.id}
      book={line.book}
      coverClassName="w-32 sm:w-40"
      footer={
        <div className="flex items-center gap-4">
          <QuantityStepper
            label={`Quantity of ${line.book.title}`}
            value={line.quantity}
            onChange={(q) => void changeCart(setQuantity(line, q))}
          />
          <button
            type="button"
            onClick={() => void changeCart(removeFromCart(line))}
            aria-label={`Remove ${line.book.title} from cart`}
            className="text-body text-link underline hover:text-link-hover"
          >
            Remove
          </button>
        </div>
      }
    />
  );

  let content;
  if (loading) content = <QueryFallback label="your cart" />;
  else if (lines.length === 0)
    content = (
      <EmptyState
        message="Your cart is empty."
        actionLabel="Continue shopping"
        actionTo={routes.home}
      />
    );
  else
    content = (
      <>
        <section
          aria-label="Items in your cart"
          className="grid gap-8 bg-layer p-6 md:grid-cols-2 xl:grid-cols-3"
        >
          {lines.map(renderLine)}
        </section>

        <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
          <AddressForm
            value={address}
            errors={errors}
            onChange={(patch) => setAddress((a) => ({ ...a, ...patch }))}
            useSaved={useSaved}
            onUseSavedChange={toggleSaved}
            hasSaved={Boolean(saved)}
          />
          <PriceSummaryPanel onPay={() => void pay()} paying={placing || paying} />
        </div>
      </>
    );

  return (
    <div className="mx-auto flex max-w-content flex-col gap-6 px-4 py-6 lg:px-6">
      <Breadcrumb items={[{ label: 'Home', to: routes.home }, { label: 'Checkout' }]} />
      <h1 className="text-heading text-fg">Shopping Cart</h1>
      <p id="cart-message" role="alert" className="text-body text-error empty:hidden">
        {message}
      </p>
      {content}
    </div>
  );
}
