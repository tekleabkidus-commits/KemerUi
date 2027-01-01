<?php

namespace App;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class InvitationMail extends Notification
{
    public function __construct(public string $token) {}

    public function via($notifiable)
    {
        return ['mail'];
    }

    public function toMail($notifiable)
    {
        return (new MailMessage)->subject('Invitation to Kemer Studio')->line('Accept within 48 hours using the invited email. If you already have an account, sign in first.')->action('Review invitation', rtrim(config('app.url'), '/').'/admin/invite#'.$this->token)->line('If you were not expecting this invitation, ignore this message.');
    }
}
