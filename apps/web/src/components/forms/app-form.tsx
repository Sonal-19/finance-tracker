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
