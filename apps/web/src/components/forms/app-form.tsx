import { createFormHook } from "@tanstack/react-form";

import { AmountField, BigAmountField } from "./amount-field";
import {
  AccountField,
  BookField,
  DateField,
  EventField,
  SegmentedField,
  SelectField,
  TimeField,
} from "./choice-fields";
import { fieldContext, formContext } from "./form-context";
import { FormError, SubmitButton } from "./form-parts";
import { CategoryField, ColorField, IconField } from "./look-fields";
import { OtpField } from "./otp-field";
import { PasswordField, TextareaField, TextField } from "./text-fields";
import {
  ChoiceGridField,
  OptionCardsField,
  SwitchField,
} from "./toggle-fields";
import { UsernameField } from "./username-field";

/*
 * The app's one TanStack Form setup. `useAppForm` is `useForm` with these
 * field components pre-bound, so a form only wires names and validators:
 *
 *   <form.AppField name="name" validators={{ onChange: zFullName }}>
 *     {(f) => <f.TextField label="Full name" />}
 *   </form.AppField>
 *
 * Every field component reads only its own field, so typing never
 * re-renders the page around it. Import this only from lazy code (routes,
 * sheets, React.lazy parts): it brings react-form and the field UI along.
 * New field types go in their own file under components/forms/ and are
 * registered here.
 */
export const { useAppForm, withForm, withFieldGroup } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {
    TextField,
    PasswordField,
    TextareaField,
    OtpField,
    UsernameField,
    AmountField,
    BigAmountField,
    DateField,
    SegmentedField,
    AccountField,
    BookField,
    EventField,
    TimeField,
    SelectField,
    IconField,
    ColorField,
    CategoryField,
    SwitchField,
    OptionCardsField,
    ChoiceGridField,
  },
  formComponents: { SubmitButton, FormError },
});
